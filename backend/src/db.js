/**
 * db.js — Antigravity AI Database Layer
 * ======================================
 * SQLite via better-sqlite3 (síncrono, sin callbacks).
 * Exporta helpers listos para usar en rutas y middleware.
 */

"use strict";

require("dotenv").config();

const Database = require("better-sqlite3");
const path     = require("path");
const fs       = require("fs");
const { v4: uuidv4 } = require("uuid");

// ── Configuración ─────────────────────────────────────────
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "../../data/antigravity.db");

// Asegurar que el directorio existe
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH, { verbose: null });

// WAL mode para mejor concurrencia de lectura
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// ── Schema ────────────────────────────────────────────────
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id              TEXT PRIMARY KEY,
      key             TEXT UNIQUE NOT NULL,
      plan            TEXT NOT NULL CHECK(plan IN ('pulse','void','singularity')),
      label           TEXT,
      tokens_used     INTEGER NOT NULL DEFAULT 0,
      tokens_month    INTEGER NOT NULL DEFAULT 0,
      month_reset_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-01','now')),
      rpm_limit       INTEGER NOT NULL DEFAULT 10,
      monthly_limit   INTEGER NOT NULL DEFAULT 100000,
      active          INTEGER NOT NULL DEFAULT 1,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at    TEXT
    );

    CREATE TABLE IF NOT EXISTS usage_logs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      key_id       TEXT NOT NULL,
      endpoint     TEXT NOT NULL,
      tokens_in    INTEGER NOT NULL DEFAULT 0,
      tokens_out   INTEGER NOT NULL DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (key_id) REFERENCES api_keys(id)
    );

    CREATE TABLE IF NOT EXISTS web_sessions (
      token       TEXT PRIMARY KEY,
      api_key_id  TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at  TEXT NOT NULL,
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id)
    );

    CREATE INDEX IF NOT EXISTS idx_api_keys_key     ON api_keys(key);
    CREATE INDEX IF NOT EXISTS idx_usage_key_id     ON usage_logs(key_id);
    CREATE INDEX IF NOT EXISTS idx_usage_created_at ON usage_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_token   ON web_sessions(token);
  `);

  console.log("[DB] Schema inicializado correctamente");
}

// ── Inicializar al importar ───────────────────────────────
initDb();

// ── PLAN LIMITS ──────────────────────────────────────────
const PLAN_DEFAULTS = {
  pulse:       { rpm_limit: 10,  monthly_limit: 100_000  },
  void:        { rpm_limit: 30,  monthly_limit: 500_000  },
  singularity: { rpm_limit: 60,  monthly_limit: 9_999_999 },
};

// ── API KEY HELPERS ───────────────────────────────────────

/** Genera una nueva API key formateada según el plan */
function generateKeyString(plan) {
  const prefix = plan === "singularity" ? "sk-sing" :
                 plan === "void"        ? "sk-void" : "sk-pulse";
  const random = uuidv4().replace(/-/g, "").slice(0, 24);
  return `${prefix}-${random}`;
}

/** Crea y guarda una nueva API key en la DB */
function createApiKey({ plan, label = null }) {
  if (!PLAN_DEFAULTS[plan]) throw new Error(`Plan inválido: ${plan}`);

  const id      = uuidv4();
  const key     = generateKeyString(plan);
  const limits  = PLAN_DEFAULTS[plan];

  const stmt = db.prepare(`
    INSERT INTO api_keys (id, key, plan, label, rpm_limit, monthly_limit)
    VALUES (@id, @key, @plan, @label, @rpm_limit, @monthly_limit)
  `);

  stmt.run({ id, key, plan, label, ...limits });
  return { id, key, plan, label, ...limits };
}

/** Busca una key por su valor string */
function findApiKey(keyStr) {
  return db.prepare("SELECT * FROM api_keys WHERE key = ? AND active = 1").get(keyStr);
}

/** Actualiza el timestamp de último uso */
const stmtUpdateLastUsed = db.prepare(
  "UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?"
);

/** Registra uso de tokens y resetea contador mensual si cambió el mes */
function recordUsage({ keyId, endpoint, tokensIn, tokensOut }) {
  // Reset mensual si es un mes nuevo
  const row = db.prepare("SELECT month_reset_at FROM api_keys WHERE id = ?").get(keyId);
  if (row) {
    const resetAt   = row.month_reset_at;
    const thisMonth = new Date().toISOString().slice(0, 7) + "-01"; // YYYY-MM-01
    if (resetAt < thisMonth) {
      db.prepare(
        "UPDATE api_keys SET tokens_month = 0, month_reset_at = ? WHERE id = ?"
      ).run(thisMonth, keyId);
    }
  }

  // Acumular tokens
  db.prepare(`
    UPDATE api_keys
    SET tokens_used  = tokens_used  + @total,
        tokens_month = tokens_month + @total
    WHERE id = @id
  `).run({ total: tokensIn + tokensOut, id: keyId });

  // Log de uso
  db.prepare(`
    INSERT INTO usage_logs (key_id, endpoint, tokens_in, tokens_out)
    VALUES (@keyId, @endpoint, @tokensIn, @tokensOut)
  `).run({ keyId, endpoint, tokensIn, tokensOut });

  // Actualizar last_used
  stmtUpdateLastUsed.run(keyId);
}

/** Verifica si una key ha superado su límite mensual de tokens */
function isOverMonthlyLimit(keyRow) {
  if (!keyRow) return true;
  const limit = Number(keyRow.monthly_limit) || 0;
  const used  = Number(keyRow.tokens_month) || 0;
  if (limit >= 9_000_000) return false; // Singularity = ilimitado
  return used >= limit;
}

/** Lista todas las keys (para admin) */
function listApiKeys() {
  return db.prepare("SELECT * FROM api_keys ORDER BY created_at DESC").all();
}

/** Desactiva una key */
function deactivateKey(id) {
  return db.prepare("UPDATE api_keys SET active = 0 WHERE id = ?").run(id);
}

// ── WEB SESSION HELPERS ───────────────────────────────────

/** Crea una sesión web para acceso al Chat UI */
function createWebSession(apiKeyId, expiresInSeconds = 86400) {
  const token = uuidv4() + uuidv4().replace(/-/g, ""); // Token largo
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

  db.prepare(`
    INSERT INTO web_sessions (token, api_key_id, expires_at)
    VALUES (?, ?, ?)
  `).run(token, apiKeyId, expiresAt);

  return { token, expiresAt };
}

/** Valida un token de sesión web */
function validateWebSession(token) {
  const session = db.prepare(`
    SELECT ws.*, ak.* FROM web_sessions ws
    JOIN api_keys ak ON ak.id = ws.api_key_id
    WHERE ws.token = ?
      AND ws.expires_at > datetime('now')
      AND ak.active = 1
  `).get(token);

  return session || null;
}

/** Elimina sesiones expiradas (ejecutar periódicamente) */
function pruneExpiredSessions() {
  const res = db.prepare("DELETE FROM web_sessions WHERE expires_at < datetime('now')").run();
  return res.changes;
}

// ── Exportar ──────────────────────────────────────────────
module.exports = {
  db,
  initDb,
  PLAN_DEFAULTS,
  createApiKey,
  findApiKey,
  recordUsage,
  isOverMonthlyLimit,
  listApiKeys,
  deactivateKey,
  createWebSession,
  validateWebSession,
  pruneExpiredSessions,
};
