/**
 * openai.js — Rutas compatibles con OpenAI API
 * ==============================================
 * Para uso con Cline, Continue.dev y cualquier cliente
 * que soporte el estándar OpenAI.
 *
 * Endpoints:
 *   POST /v1/chat/completions  (streaming y no-streaming)
 *   GET  /v1/models
 */

"use strict";

const express = require("express");
const router  = express.Router();
const { requireApiKey } = require("../middleware/auth");
const { recordUsage }  = require("../db");

// getWorkerProxy es inyectado desde index.js para acceder al estado del WebSocket
let workerProxy = null;
function setWorkerProxy(proxy) { workerProxy = proxy; }

// ── GET /v1/models ────────────────────────────────────────
router.get("/models", requireApiKey, (req, res) => {
  res.json({
    object: "list",
    data: [
      {
        id:       "dolphin-uncensored",
        object:   "model",
        created:  1720000000,
        owned_by: "antigravity-ai",
        permission: [],
        root:     "dolphin-uncensored",
        parent:   null,
      },
    ],
  });
});

// ── POST /v1/chat/completions ────────────────────────────
router.post("/chat/completions", requireApiKey, async (req, res) => {
  const { messages, stream = false, max_tokens, temperature, top_p, model } = req.body;

  // Validar payload mínimo
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: { message: "El campo 'messages' es requerido y debe ser un array no vacío.", type: "invalid_request_error" },
    });
  }

  if (!workerProxy || !workerProxy.isConnected()) {
    return res.status(503).json({
      error: { message: "El motor de IA está temporalmente no disponible. Intenta en unos segundos.", type: "server_error" },
    });
  }

  const keyId    = req.apiKey.id;
  const endpoint = "/v1/chat/completions";

  if (stream) {
    // ── Streaming: SSE ────────────────────────────────
    res.setHeader("Content-Type",  "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection",    "keep-alive");
    res.setHeader("X-Accel-Buffering", "no"); // para Nginx

    let tokensIn  = 0;
    let tokensOut = 0;

    try {
      await workerProxy.request(
        { messages, stream: true, options: { model, max_tokens, temperature, top_p, slot_key: `key-${keyId}` } },
        // onChunk
        (delta) => {
          tokensOut++;
          const payload = JSON.stringify({
            id:      `chatcmpl-${Date.now()}`,
            object:  "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model:   "dolphin-uncensored",
            choices: [{ index: 0, delta: { content: delta }, finish_reason: null }],
          });
          res.write(`data: ${payload}\n\n`);
        },
        // onDone
        (usage) => {
          tokensIn  = usage?.prompt_tokens     || messages.reduce((a, m) => a + (m.content?.length || 0) / 4, 0);
          tokensOut = usage?.completion_tokens || tokensOut;

          res.write(`data: ${JSON.stringify({
            id:      `chatcmpl-${Date.now()}`,
            object:  "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model:   "dolphin-uncensored",
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          })}\n\n`);
          res.write("data: [DONE]\n\n");
          res.end();

          recordUsage({ keyId, endpoint, tokensIn: Math.ceil(tokensIn), tokensOut });
        },
        // onError
        (errMsg) => {
          res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
          res.end();
        }
      );
    } catch (err) {
      if (!res.headersSent) {
        res.status(503).json({ error: { message: err.message, type: "server_error" } });
      } else {
        res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
        res.end();
      }
    }
  } else {
    // ── Non-streaming: respuesta completa ────────────
    let fullText  = "";
    let tokensIn  = 0;
    let tokensOut = 0;

    try {
      await workerProxy.request(
        { messages, stream: true, options: { model, max_tokens, temperature, top_p, slot_key: `key-${keyId}` } },
        (delta) => { fullText += delta; tokensOut++; },
        (usage) => {
          tokensIn  = usage?.prompt_tokens     || Math.ceil(messages.reduce((a, m) => a + (m.content?.length || 0) / 4, 0));
          tokensOut = usage?.completion_tokens || tokensOut;
        },
        null
      );

      recordUsage({ keyId, endpoint, tokensIn, tokensOut });

      res.json({
        id:      `chatcmpl-${Date.now()}`,
        object:  "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model:   "dolphin-uncensored",
        choices: [{
          index:         0,
          message:       { role: "assistant", content: fullText },
          finish_reason: "stop",
        }],
        usage: {
          prompt_tokens:     tokensIn,
          completion_tokens: tokensOut,
          total_tokens:      tokensIn + tokensOut,
        },
      });
    } catch (err) {
      res.status(503).json({ error: { message: err.message, type: "server_error" } });
    }
  }
});

module.exports = { router, setWorkerProxy };
