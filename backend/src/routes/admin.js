/**
 * admin.js — Rutas de administración del sistema
 * ================================================
 * Planes: V1 (pulse) | V2 (void) | V3 (singularity)
 * IP tracking activado.
 *
 * POST /api/admin/keys/generate   — Genera nueva key
 * GET  /api/admin/keys            — Lista todas las keys con IP
 * POST /api/admin/keys/:id/deactivate  — Desactiva
 * DELETE /api/admin/keys/:id      — Elimina permanentemente
 * GET  /api/admin/stats           — Estadísticas
 * POST /api/webhooks/crypto       — Webhook pagos
 */

"use strict";

const express = require("express");
const router  = express.Router();
const crypto  = require("crypto");

const { requireAdminKey }                           = require("../middleware/auth");
const { createApiKey, listApiKeys, deactivateKey, db } = require("../db");

// Mapeo V1/V2/V3 <-> plan interno
const PLAN_ALIAS = { V1: "pulse", V2: "void", V3: "singularity" };
const PLAN_LABEL = { pulse: "V1", void: "V2", singularity: "V3" };

function resolveAlias(p) { return PLAN_ALIAS[p] || p; }

// ── POST /api/admin/keys/generate ────────────────────────
router.post("/keys/generate", requireAdminKey, (req, res) => {
  let { plan, label } = req.body || {};
  plan = resolveAlias(plan);

  if (!plan || !["pulse", "void", "singularity"].includes(plan)) {
    return res.status(400).json({
      error: "Campo 'plan' requerido. Valores válidos: V1, V2, V3 (o pulse, void, singularity)",
    });
  }

  try {
    const newKey = createApiKey({ plan, label: label || null });
    console.log(`[ADMIN] Nueva key creada: plan=${plan} (${PLAN_LABEL[plan]}) id=${newKey.id}`);
    res.status(201).json({ ok: true, apiKey: { ...newKey, planLabel: PLAN_LABEL[plan] } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/keys ───────────────────────────────────
router.get("/keys", requireAdminKey, (req, res) => {
  try {
    const keys = db.prepare(`
      SELECT ak.*,
        (SELECT last_ip FROM web_sessions ws WHERE ws.api_key_id = ak.id ORDER BY ws.created_at DESC LIMIT 1) AS last_ip,
        (SELECT COUNT(*) FROM web_sessions ws2 WHERE ws2.api_key_id = ak.id AND ws2.expires_at > datetime('now')) AS active_sessions
      FROM api_keys ak
      ORDER BY ak.created_at DESC
    `).all();

    const sanitized = keys.map((k) => ({
      ...k,
      key: k.key,
      planLabel: PLAN_LABEL[k.plan] || k.plan,
    }));
    res.json({ ok: true, count: sanitized.length, keys: sanitized });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/keys/:id/deactivate ──────────────────
router.post("/keys/:id/deactivate", requireAdminKey, (req, res) => {
  const { id } = req.params;
  try {
    deactivateKey(id);
    res.json({ ok: true, message: `Key ${id} desactivada` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/admin/keys/:id ────────────────────────────
router.delete("/keys/:id", requireAdminKey, (req, res) => {
  const { id } = req.params;
  try {
    // Eliminar sesiones relacionadas primero
    db.prepare("DELETE FROM web_sessions WHERE api_key_id = ?").run(id);
    db.prepare("DELETE FROM usage_logs WHERE key_id = ?").run(id);
    const result = db.prepare("DELETE FROM api_keys WHERE id = ?").run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: "Key no encontrada" });
    }
    res.json({ ok: true, message: `Key ${id} eliminada permanentemente` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/keys/:id/activate ────────────────────
router.post("/keys/:id/activate", requireAdminKey, (req, res) => {
  const { id } = req.params;
  try {
    db.prepare("UPDATE api_keys SET active = 1 WHERE id = ?").run(id);
    res.json({ ok: true, message: `Key ${id} activada` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/keys/:id/change-plan ─────────────────
router.post("/keys/:id/change-plan", requireAdminKey, (req, res) => {
  const { id } = req.params;
  let { plan } = req.body || {};
  plan = resolveAlias(plan);

  if (!plan || !["pulse", "void", "singularity"].includes(plan)) {
    return res.status(400).json({ error: "Plan inválido. Usa V1, V2 o V3" });
  }

  try {
    const { PLAN_DEFAULTS } = require("../db");
    const limits = PLAN_DEFAULTS[plan];
    db.prepare("UPDATE api_keys SET plan = ?, rpm_limit = ?, monthly_limit = ? WHERE id = ?")
      .run(plan, limits.rpm_limit, limits.monthly_limit, id);
    res.json({ ok: true, plan, planLabel: PLAN_LABEL[plan] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/keys/:id/update-key ──────────────────
router.post("/keys/:id/update-key", requireAdminKey, (req, res) => {
  const { id } = req.params;
  const { key, label } = req.body || {};

  if (!key) {
    return res.status(400).json({ error: "El campo 'key' es requerido para actualizar." });
  }

  try {
    // Verificar si la nueva key ya está en uso por otro ID
    const exists = db.prepare("SELECT id FROM api_keys WHERE key = ? AND id != ?").get(key, id);
    if (exists) {
      return res.status(400).json({ error: "Esta API Key ya está registrada por otro usuario." });
    }

    db.prepare("UPDATE api_keys SET key = ?, label = ? WHERE id = ?").run(key, label || null, id);
    console.log(`[ADMIN] Key actualizada: id=${id} nuevaKey=${key}`);
    res.json({ ok: true, message: "Key actualizada correctamente", key, label });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/stats ──────────────────────────────────
router.get("/stats", requireAdminKey, (req, res) => {
  try {
    const stats = db.prepare(`
      SELECT
        COUNT(*)                                     AS total_keys,
        SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_keys,
        SUM(tokens_used)                             AS total_tokens,
        SUM(CASE WHEN plan='singularity' AND active=1 THEN 1 ELSE 0 END) AS v3_active,
        SUM(CASE WHEN plan='void'        AND active=1 THEN 1 ELSE 0 END) AS v2_active,
        SUM(CASE WHEN plan='pulse'       AND active=1 THEN 1 ELSE 0 END) AS v1_active
      FROM api_keys
    `).get();

    const recentLogs = db.prepare(`
      SELECT endpoint, COUNT(*) as requests, SUM(tokens_in+tokens_out) as tokens
      FROM usage_logs
      WHERE created_at > datetime('now', '-24 hours')
      GROUP BY endpoint
      ORDER BY requests DESC
    `).all();

    res.json({ ok: true, stats, last24h: recentLogs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/webhooks/crypto ─────────────────────────────
router.post("/crypto", (req, res) => {
  const WEBHOOK_SECRET = process.env.CRYPTO_WEBHOOK_SECRET || "";

  const nowPaymentsSig = req.headers["x-nowpayments-sig"];
  const coingateSig    = req.headers["x-coingate-signature"];

  let verified = false;
  const rawBody = JSON.stringify(req.body);

  if (nowPaymentsSig && WEBHOOK_SECRET) {
    const sortedBody  = JSON.stringify(sortObjectDeep(req.body));
    const expected    = crypto.createHmac("sha512", WEBHOOK_SECRET).update(sortedBody).digest("hex");
    
    // Pre-hash con SHA-256 para asegurar igual longitud de buffer y evitar RangeError crashes
    const sigHash      = crypto.createHash("sha256").update(nowPaymentsSig).digest();
    const expectedHash = crypto.createHash("sha256").update(expected).digest();
    verified = crypto.timingSafeEqual(sigHash, expectedHash);
  } else if (coingateSig && WEBHOOK_SECRET) {
    const expected = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");
    
    // Pre-hash con SHA-256 para asegurar igual longitud de buffer y evitar RangeError crashes
    const sigHash      = crypto.createHash("sha256").update(coingateSig).digest();
    const expectedHash = crypto.createHash("sha256").update(expected).digest();
    verified = crypto.timingSafeEqual(sigHash, expectedHash);
  } else if (!WEBHOOK_SECRET) {
    if (process.env.NODE_ENV === "development") {
      verified = true;
      console.warn("[WEBHOOK] CRYPTO_WEBHOOK_SECRET no configurado — modo debug activo");
    }
  }

  if (!verified) {
    console.warn("[WEBHOOK] Firma inválida recibida");
    return res.status(401).json({ error: "Firma inválida" });
  }

  const body   = req.body;
  const isPaid = isPaymentCompleted(body);

  if (!isPaid) {
    return res.json({ ok: true, action: "ignored", reason: "Pago no confirmado aún" });
  }

  const meta  = extractMeta(body);
  let   plan  = resolveAlias(meta.plan || "V1");
  const label = meta.label || meta.email || null;

  if (!["pulse", "void", "singularity"].includes(plan)) {
    console.warn(`[WEBHOOK] Plan desconocido: ${plan}`);
    return res.status(400).json({ error: `Plan inválido: ${plan}` });
  }

  try {
    const newKey = createApiKey({ plan, label });
    console.log(`[WEBHOOK] Pago confirmado → Key generada: plan=${plan} label=${label} id=${newKey.id}`);
    res.json({ ok: true, action: "key_generated", plan, planLabel: PLAN_LABEL[plan], label, apiKey: newKey.key });
  } catch (err) {
    console.error("[WEBHOOK] Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Helpers ───────────────────────────────────────────────
function isPaymentCompleted(body) {
  if (body.payment_status === "finished" || body.payment_status === "confirmed") return true;
  if (body.status === "paid") return true;
  return false;
}

function extractMeta(body) {
  const desc = body.order_description || body.order_id || "";
  try {
    const parsed = JSON.parse(desc);
    if (parsed && typeof parsed === "object") return parsed;
  } catch { /* noop */ }
  if (body.metadata && typeof body.metadata === "object") return body.metadata;
  if (body.purchase_units?.[0]?.custom_id) {
    try { return JSON.parse(body.purchase_units[0].custom_id); } catch { /* noop */ }
  }
  return {};
}

function sortObjectDeep(obj) {
  if (Array.isArray(obj)) return obj.map(sortObjectDeep);
  if (obj && typeof obj === "object") {
    return Object.keys(obj).sort().reduce((acc, k) => {
      acc[k] = sortObjectDeep(obj[k]);
      return acc;
    }, {});
  }
  return obj;
}

module.exports = router;
