/**
 * auth.js — Middleware de autenticación Antigravity AI
 * =====================================================
 * Planes: V1 (pulse) | V2 (void) | V3 (singularity)
 * Incluye tracking de IP del cliente.
 */

"use strict";

require("dotenv").config();

const { findApiKey, isOverMonthlyLimit, validateWebSession, db } = require("../db");

// ── Rate Limiter en memoria (sliding window) ──────────────
const rateLimitWindows = new Map();

function checkRateLimit(keyId, rpmLimit) {
  const now     = Date.now();
  const window  = 60_000;
  const history = rateLimitWindows.get(keyId) || [];
  const recent  = history.filter((ts) => now - ts < window);

  if (recent.length >= rpmLimit) {
    return { allowed: false, remaining: 0, resetInMs: window - (now - recent[0]) };
  }

  recent.push(now);
  rateLimitWindows.set(keyId, recent);
  return { allowed: true, remaining: rpmLimit - recent.length, resetInMs: 0 };
}

setInterval(() => {
  const now = Date.now();
  for (const [keyId, history] of rateLimitWindows.entries()) {
    const recent = history.filter((ts) => now - ts < 60_000);
    if (recent.length === 0) {
      rateLimitWindows.delete(keyId);
    } else {
      rateLimitWindows.set(keyId, recent);
    }
  }
}, 5 * 60 * 1000).unref();

// Helper: extraer IP real del request
function extractIP(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (fwd) return fwd.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

// Mapeo plan interno → etiqueta
const PLAN_LABEL = { pulse: "V1", void: "V2", singularity: "V3" };

// ── 1. API Key Middleware ─────────────────────────────────
function requireApiKey(req, res, next) {
  const authHeader = req.headers["authorization"];

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: { message: "API key requerida. Usa: Authorization: Bearer sk-xxx", type: "invalid_api_key" },
    });
  }

  const keyStr = authHeader.slice(7).trim();
  const keyRow = findApiKey(keyStr);
  if (!keyRow) {
    return res.status(401).json({
      error: { message: "API key inválida o desactivada", type: "invalid_api_key" },
    });
  }

  if (isOverMonthlyLimit(keyRow)) {
    return res.status(429).json({
      error: {
        message: `Límite mensual de tokens alcanzado para el plan ${PLAN_LABEL[keyRow.plan] || keyRow.plan}. Contacta soporte.`,
        type: "quota_exceeded",
      },
    });
  }

  const rl = checkRateLimit(keyRow.id, keyRow.rpm_limit);
  if (!rl.allowed) {
    res.set("Retry-After", Math.ceil(rl.resetInMs / 1000));
    return res.status(429).json({
      error: {
        message: `Rate limit excedido. Límite: ${keyRow.rpm_limit} RPM. Reintenta en ${Math.ceil(rl.resetInMs / 1000)}s.`,
        type: "rate_limit_exceeded",
      },
    });
  }

  // Track IP
  try {
    db.prepare("UPDATE api_keys SET last_ip = ? WHERE id = ?").run(extractIP(req), keyRow.id);
  } catch(e) { /* non-critical */ }

  req.apiKey = {
    id:           keyRow.id,
    plan:         keyRow.plan,
    planLabel:    PLAN_LABEL[keyRow.plan] || keyRow.plan,
    rpmLimit:     keyRow.rpm_limit,
    monthlyLimit: keyRow.monthly_limit,
    tokensMonth:  keyRow.tokens_month,
    remaining:    rl.remaining,
  };

  next();
}

// ── 2. Web Session Middleware ─────────────────────────────
function requireWebSession(req, res, next) {
  const cookieHeader = req.headers["cookie"] || "";
  const cookieMatch  = cookieHeader.match(/ag_session=([^;]+)/);
  const cookieToken  = cookieMatch ? cookieMatch[1] : null;
  const headerToken  = req.headers["x-ag-session"] || null;
  const token        = cookieToken || headerToken;

  if (!token) {
    return res.status(401).json({
      error: { message: "Sesión web requerida. Inicia sesión primero.", type: "unauthenticated" },
    });
  }

  const session = validateWebSession(token);
  if (!session) {
    return res.status(401).json({
      error: { message: "Sesión inválida o expirada.", type: "session_expired" },
    });
  }

  if (isOverMonthlyLimit(session)) {
    return res.status(429).json({
      error: {
        message: `Límite mensual de tokens alcanzado para el plan ${PLAN_LABEL[session.plan] || session.plan}.`,
        type: "quota_exceeded",
        tokensMonth:   session.tokens_month,
        monthlyLimit:  session.monthly_limit,
      },
    });
  }

  const rl = checkRateLimit(session.api_key_id, session.rpm_limit);
  if (!rl.allowed) {
    res.set("Retry-After", Math.ceil(rl.resetInMs / 1000));
    return res.status(429).json({
      error: {
        message: `Rate limit excedido. Reintenta en ${Math.ceil(rl.resetInMs / 1000)}s.`,
        type: "rate_limit_exceeded",
      },
    });
  }

  // Track IP in session
  const clientIP = extractIP(req);
  try {
    db.prepare("UPDATE web_sessions SET last_ip = ? WHERE token = ?").run(clientIP, token);
    db.prepare("UPDATE api_keys SET last_ip = ? WHERE id = ?").run(clientIP, session.api_key_id);
  } catch(e) { /* non-critical */ }

  req.webSession = {
    id:           session.api_key_id,
    plan:         session.plan,
    planLabel:    PLAN_LABEL[session.plan] || session.plan,
    rpmLimit:     session.rpm_limit,
    tokensMonth:  session.tokens_month,
    monthlyLimit: session.monthly_limit,
  };

  next();
}

const crypto = require("crypto");

// ── 3. Admin Key Middleware ───────────────────────────────
function requireAdminKey(req, res, next) {
  const ADMIN_KEY  = process.env.ADMIN_KEY;
  const authHeader = req.headers["authorization"];

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Admin key requerida" });
  }

  const provided = authHeader.slice(7).trim();
  if (!ADMIN_KEY) {
    return res.status(403).json({ error: "Admin key no configurada en el servidor" });
  }

  // Comparación segura en tiempo constante contra ataques de tiempo (usando hashes SHA-256)
  const providedHash = crypto.createHash("sha256").update(provided).digest();
  const adminHash    = crypto.createHash("sha256").update(ADMIN_KEY).digest();
  
  if (!crypto.timingSafeEqual(providedHash, adminHash)) {
    return res.status(403).json({ error: "Admin key inválida" });
  }

  next();
}

module.exports = { requireApiKey, requireWebSession, requireAdminKey, checkRateLimit, extractIP };
