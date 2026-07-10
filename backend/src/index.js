/**
 * index.js — Antigravity AI Backend — Servidor Principal
 * =======================================================
 * Arranca:
 *   1. Express (API REST en puerto PORT)
 *   2. WebSocket Server (puerto WS_WORKER_PORT) — solo para el worker local
 *   3. WorkerProxy — gestiona el túnel y las peticiones concurrentes
 */

"use strict";

require("dotenv").config();

const http    = require("http");
const express = require("express");
const cors    = require("cors");
const helmet  = require("helmet");
const { WebSocketServer } = require("ws");
const { v4: uuidv4 }      = require("uuid");

// ── Config ────────────────────────────────────────────────
const PORT            = parseInt(process.env.PORT)            || 4000;
const WS_WORKER_PORT  = parseInt(process.env.WS_WORKER_PORT)  || 3001;
const WS_AUTH_TOKEN   = process.env.WS_AUTH_TOKEN             || "";
const WORKER_TIMEOUT  = parseInt(process.env.WORKER_TIMEOUT_MS) || 90_000;
const SERVICE_NAME    = process.env.SERVICE_NAME              || "antigravity-ai-backend";

// ── Logger ────────────────────────────────────────────────
const log = (level, msg, extra = "") =>
  console.log(`[${new Date().toISOString()}] [${level.toUpperCase()}] [${SERVICE_NAME}] ${msg}${extra ? " — " + extra : ""}`);

// ══════════════════════════════════════════════════════════
//  WORKER PROXY
//  Gestiona el WebSocket del worker y las peticiones pendientes
// ══════════════════════════════════════════════════════════
class WorkerProxy {
  constructor() {
    this._ws        = null;   // WebSocket activo del worker
    this._pending   = new Map(); // requestId → { onChunk, onDone, onError, timer }
    
    // Caché LRU de asignación de slots (Punto 2)
    this._slotOwners = new Map(); // slotId (0..3) -> slotKey (null o string)
    this._keyToSlot  = new Map(); // slotKey -> slotId
    this._lruList    = [0, 1, 2, 3]; // Slots ordenados por recencia de uso (índice 0 = Least Recently Used)
  }

  /** Conecta un WebSocket de worker recién autenticado */
  attach(ws) {
    // Si había uno anterior, cerrarlo
    if (this._ws && this._ws.readyState === 1 /* OPEN */) {
      log("warn", "Reemplazando worker anterior");
      this._ws.close(1000, "replaced");
    }
    this._ws = ws;
    log("info", "✓ Worker conectado y listo");

    ws.on("message", (data) => this._handleMessage(data));
    ws.on("close",   ()     => this._handleClose());
    ws.on("error",   (err)  => log("error", `Worker WS error: ${err.message}`));
  }

  isConnected() {
    return this._ws !== null && this._ws.readyState === 1;
  }

  /**
   * Envía una petición al worker y gestiona callbacks de streaming.
   * Retorna una Promise que resuelve cuando el worker llama onDone o onError.
   */
  request(payload, onChunk, onDone, onError) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected()) {
        return reject(new Error("Worker no conectado"));
      }

      // Asignación de slot_id dinámico persistente con política LRU (Slot Affinity - Punto 2)
      if (payload.options && payload.options.slot_key) {
        const sk = payload.options.slot_key;
        let slotId;

        if (this._keyToSlot.has(sk)) {
          // El usuario ya tiene asignado un slot. Lo recuperamos.
          slotId = this._keyToSlot.get(sk);
          // Actualizamos la recencia: mover slotId al final de lruList (más recientemente usado)
          this._lruList = this._lruList.filter(id => id !== slotId);
          this._lruList.push(slotId);
        } else {
          // Si hay algún slot libre (no asignado a ninguna llave), lo tomamos
          let freeSlotId = -1;
          for (let i = 0; i < 4; i++) {
            if (!this._slotOwners.get(i)) {
              freeSlotId = i;
              break;
            }
          }

          if (freeSlotId !== -1) {
            slotId = freeSlotId;
          } else {
            // Todos los slots están ocupados. Desalojamos el Least Recently Used (índice 0 de lruList)
            slotId = this._lruList[0];
            const victimKey = this._slotOwners.get(slotId);
            if (victimKey) {
              this._keyToSlot.delete(victimKey);
              log("info", `LRU Eviction: Desalojando slot_id ${slotId} perteneciente a ${victimKey}`);
            }
          }

          // Registrar la nueva asignación
          this._slotOwners.set(slotId, sk);
          this._keyToSlot.set(sk, slotId);
          
          // Mover al final de lruList
          this._lruList = this._lruList.filter(id => id !== slotId);
          this._lruList.push(slotId);
        }

        payload.options.slot_id = slotId;
        log("info", `Afinidad LRU: Asignado slot_id ${slotId} para ${sk}. LRU State: [${this._lruList.join(", ")}]`);
      }

      const requestId = uuidv4();
      let settled = false;

      const settle = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._pending.delete(requestId);
        fn(arg);
        resolve();
      };

      // Timeout de seguridad
      const timer = setTimeout(() => {
        settle(() => {
          if (onError) onError("Timeout: el worker no respondió a tiempo");
          reject(new Error("Worker timeout"));
        });
      }, WORKER_TIMEOUT);

      this._pending.set(requestId, {
        onChunk,
        onDone:  (usage) => settle(() => onDone && onDone(usage)),
        onError: (msg)   => settle(() => { if (onError) onError(msg); reject(new Error(msg)); }),
        timer,
      });

      this._ws.send(JSON.stringify({ type: "request", requestId, ...payload }));
    });
  }

  _handleMessage(data) {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }

    const { type, requestId } = msg;

    if (type === "hello" || type === "pong") return;

    const pending = this._pending.get(requestId);
    if (!pending) {
      log("warn", `Mensaje para requestId desconocido: ${requestId}`);
      return;
    }

    if (type === "chunk") {
      if (pending.onChunk && msg.delta) pending.onChunk(msg.delta);
    } else if (type === "done") {
      pending.onDone(msg.usage);
    } else if (type === "error") {
      pending.onError(msg.message || "Error desconocido del worker");
    }
  }

  _handleClose() {
    log("warn", "Worker desconectado");
    this._ws = null;
    // Rechazar todas las peticiones pendientes
    for (const [requestId, pending] of this._pending.entries()) {
      clearTimeout(pending.timer);
      pending.onError("Worker desconectado durante la generación");
      this._pending.delete(requestId);
    }
  }
}

// ══════════════════════════════════════════════════════════
//  EXPRESS APP
// ══════════════════════════════════════════════════════════
const app    = express();
const proxy  = new WorkerProxy();

// ── Middlewares globales ──────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin:      true,
  credentials: true,
  methods:     ["GET", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-ag-session"],
}));
app.use(express.json({ limit: "2mb" }));

// ── Rutas ─────────────────────────────────────────────────
const { router: openaiRouter, setWorkerProxy: setOAIProxy } = require("./routes/openai");
const { router: chatRouter,   setWorkerProxy: setChatProxy } = require("./routes/chat");
const adminRouter = require("./routes/admin");

setOAIProxy(proxy);
setChatProxy(proxy);

app.use("/v1",          openaiRouter);    // /v1/chat/completions, /v1/models
app.use("/api",         chatRouter);      // /api/ai/chat, /api/auth/login, /api/auth/logout
app.use("/api/admin",   adminRouter);     // /api/admin/keys, /api/admin/stats
app.use("/api/webhooks", adminRouter);    // /api/webhooks/crypto

// ── Health check ─────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({
    status:        "ok",
    service:       SERVICE_NAME,
    workerOnline:  proxy.isConnected(),
    timestamp:     new Date().toISOString(),
  });
});

// ── 404 catch-all ────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.path}` });
});

// ── Error handler ────────────────────────────────────────
app.use((err, req, res, _next) => {
  log("error", err.message, err.stack?.split("\n")[1] || "");
  res.status(500).json({ error: "Error interno del servidor" });
});

// ══════════════════════════════════════════════════════════
//  WEBSOCKET SERVER — Canal del worker (puerto separado)
// ══════════════════════════════════════════════════════════
const wsServer = new WebSocketServer({ port: WS_WORKER_PORT });

wsServer.on("connection", (ws, req) => {
  const clientIP   = req.socket.remoteAddress;
  const workerToken = req.headers["x-worker-token"] || "";
  const workerId   = req.headers["x-worker-id"]    || "unknown";

  // Verificar token de autenticación del worker de forma segura contra timing attacks
  const crypto = require("crypto");
  const tokenHash = crypto.createHash("sha256").update(workerToken).digest();
  const serverHash = crypto.createHash("sha256").update(WS_AUTH_TOKEN).digest();
  
  if (!WS_AUTH_TOKEN || !crypto.timingSafeEqual(tokenHash, serverHash)) {
    log("warn", `Worker rechazado desde ${clientIP} — token inválido`);
    ws.close(4001, "Unauthorized");
    return;
  }

  log("info", `Worker autenticado: id=${workerId} ip=${clientIP}`);
  proxy.attach(ws);

  // Keepalive: ping cada 30s
  const pingInterval = setInterval(() => {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "ping" }));
    } else {
      clearInterval(pingInterval);
    }
  }, 30_000);

  ws.on("close", () => clearInterval(pingInterval));
});

wsServer.on("error", (err) => log("error", `WS Server error: ${err.message}`));

// ══════════════════════════════════════════════════════════
//  ARRANQUE
// ══════════════════════════════════════════════════════════
const server = app.listen(PORT, "0.0.0.0", () => {
  log("info", `✓ Express corriendo en http://0.0.0.0:${PORT}`);
  log("info", `✓ WebSocket worker en ws://0.0.0.0:${WS_WORKER_PORT}`);
  log("info", `✓ Motor IA: ${proxy.isConnected() ? "ONLINE" : "Esperando worker..."}`);
});

// ── Graceful shutdown ─────────────────────────────────────
const shutdown = (signal) => {
  log("info", `${signal} recibido — apagando...`);
  server.close(() => {
    wsServer.close(() => {
      log("info", "Servidor apagado limpiamente");
      process.exit(0);
    });
  });
  setTimeout(() => process.exit(1), 10_000); // forzar en 10s
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
