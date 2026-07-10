/**
 * chat.js — Endpoint interno Chat Web UI
 * =======================================
 * Usado exclusivamente por el frontend Next.js en /chat.
 * Auth: sesión web (cookie ag_session o header x-ag-session)
 *
 * POST /api/ai/chat
 *   Body: { messages: [], options?: {} }
 *   Response: SSE stream
 *
 * POST /api/auth/login
 *   Body: { apiKey: string }
 *   Response: { token, plan, expiresAt }
 *
 * POST /api/auth/logout
 *   Borra la sesión
 */

"use strict";

const express = require("express");
const router  = express.Router();

const { requireWebSession }                     = require("../middleware/auth");
const { findApiKey, createWebSession, recordUsage, pruneExpiredSessions } = require("../db");

// Limpieza de sesiones expiradas cada hora
setInterval(pruneExpiredSessions, 60 * 60 * 1000);

// ── workerProxy inyectado desde index.js ──────────────────
let workerProxy = null;
function setWorkerProxy(proxy) { workerProxy = proxy; }

// ── POST /api/auth/login ─────────────────────────────────
// El usuario introduce su API Key en la UI de /chat y obtiene un token de sesión
router.post("/auth/login", (req, res) => {
  const { apiKey } = req.body || {};

  if (!apiKey || typeof apiKey !== "string") {
    return res.status(400).json({ error: "Campo 'apiKey' requerido" });
  }

  const keyRow = findApiKey(apiKey);
  if (!keyRow) {
    return res.status(401).json({ error: "API Key inválida o desactivada" });
  }

  const SESSION_EXPIRES_IN = parseInt(process.env.SESSION_EXPIRES_IN) || 86400;
  const session = createWebSession(keyRow.id, SESSION_EXPIRES_IN);

  // Enviar cookie httpOnly (más seguro) + respuesta JSON (añadiendo Secure solo si es HTTPS)
  const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https";
  const secureCookie = isSecure ? "; Secure" : "";
  res.setHeader("Set-Cookie",
    `ag_session=${session.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_EXPIRES_IN}${secureCookie}`
  );

  res.json({
    ok:        true,
    plan:      keyRow.plan,
    label:     keyRow.label,
    expiresAt: session.expiresAt,
  });
});

// ── POST /api/auth/logout ────────────────────────────────
router.post("/auth/logout", (req, res) => {
  res.setHeader("Set-Cookie", "ag_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict");
  res.json({ ok: true });
});

// ── POST /api/ai/chat ────────────────────────────────────
router.post("/ai/chat", requireWebSession, async (req, res) => {
  const { messages, options = {} } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Campo 'messages' requerido y no vacío" });
  }

  if (!workerProxy || !workerProxy.isConnected()) {
    return res.status(503).json({ error: "Motor de IA no disponible. Intenta en unos segundos." });
  }

  const keyId    = req.webSession.id;
  const endpoint = "/api/ai/chat";

  // Cabeceras SSE
  res.setHeader("Content-Type",      "text/event-stream");
  res.setHeader("Cache-Control",     "no-cache");
  res.setHeader("Connection",        "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let tokensIn  = 0;
  let tokensOut = 0;

  // Función helper para enviar eventos SSE tipados
  const sendEvent = (eventType, data) => {
    res.write(`event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await workerProxy.request(
      { messages, stream: true, options: { ...options, slot_key: `key-${keyId}` } },
      // onChunk: token de texto
      (delta) => {
        tokensOut++;
        sendEvent("delta", { content: delta });
      },
      // onDone
      (usage) => {
        tokensIn  = usage?.prompt_tokens     || Math.ceil(messages.reduce((a, m) => a + (m.content?.length || 0) / 4, 0));
        tokensOut = usage?.completion_tokens || tokensOut;

        sendEvent("done", { usage: { tokensIn, tokensOut } });
        res.end();

        recordUsage({ keyId, endpoint, tokensIn, tokensOut });
      },
      // onError
      (errMsg) => {
        sendEvent("error", { message: errMsg });
        res.end();
      }
    );
  } catch (err) {
    if (!res.writableEnded) {
      sendEvent("error", { message: "Error interno del servidor" });
      res.end();
    }
  }
});

// ── GET /api/ai/status ───────────────────────────────────
// Estado rápido del worker (sin auth) para el health indicator del UI
router.get("/ai/status", (req, res) => {
  const connected = workerProxy ? workerProxy.isConnected() : false;
  res.json({
    status:    connected ? "online" : "offline",
    model:     "dolphin-uncensored",
    timestamp: new Date().toISOString(),
  });
});

module.exports = { router, setWorkerProxy };
