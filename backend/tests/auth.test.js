const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "antigravity-test-"));
process.env.DB_PATH = path.join(tmpDir, "test.db");

const {
  db,
  createApiKey,
  findApiKey,
  recordUsage,
  isOverMonthlyLimit,
  deactivateKey,
  createWebSession,
  validateWebSession,
} = require("../src/db");

const { checkRateLimit, requireApiKey, extractIP } = require("../src/middleware/auth");

test.after(() => {
  try {
    db.close();
  } catch (_) {}
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("createApiKey, findApiKey, and deactivateKey manage SQLite keys", () => {
  const created = createApiKey({ plan: "pulse", label: "ci-key" });
  assert.ok(created.key.startsWith("sk-pulse-"));

  const found = findApiKey(created.key);
  assert.equal(found.id, created.id);
  assert.equal(found.plan, "pulse");

  deactivateKey(created.id);
  assert.equal(findApiKey(created.key), undefined);
});

test("recordUsage and isOverMonthlyLimit track token quotas", () => {
  const created = createApiKey({ plan: "pulse", label: "quota-key" });
  recordUsage({ keyId: created.id, endpoint: "/v1/chat", tokensIn: 60000, tokensOut: 45000 });

  const row = findApiKey(created.key);
  assert.equal(row.tokens_used, 105000);
  assert.equal(isOverMonthlyLimit(row), true);

  const unlimited = createApiKey({ plan: "singularity", label: "unlim" });
  assert.equal(isOverMonthlyLimit(findApiKey(unlimited.key)), false);
});

test("createWebSession and validateWebSession manage active sessions", () => {
  const created = createApiKey({ plan: "void", label: "web-key" });
  const session = createWebSession(created.id, 3600);
  const valid = validateWebSession(session.token);
  assert.ok(valid);
  assert.equal(valid.api_key_id, created.id);
  assert.equal(validateWebSession("nonexistent-token"), null);
});

test("checkRateLimit enforces RPM sliding window", () => {
  const keyId = "rate-limit-test-key";
  assert.equal(checkRateLimit(keyId, 2).allowed, true);
  assert.equal(checkRateLimit(keyId, 2).allowed, true);
  const blocked = checkRateLimit(keyId, 2);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
});

test("requireApiKey rejects missing token with 401 and allows valid token", () => {
  const created = createApiKey({ plan: "pulse", label: "mw-key" });

  let statusCode = 200;
  let body = null;
  let nextCalled = false;

  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  requireApiKey({ headers: {} }, mockRes, () => {
    nextCalled = true;
  });
  assert.equal(statusCode, 401);
  assert.equal(nextCalled, false);
  assert.equal(body.error.type, "invalid_api_key");

  statusCode = 200;
  requireApiKey(
    { headers: { authorization: `Bearer ${created.key}` } },
    mockRes,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(nextCalled, true);
});

test("extractIP prefers x-forwarded-for first address", () => {
  const ip = extractIP({
    headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    socket: { remoteAddress: "127.0.0.1" },
  });
  assert.equal(ip, "203.0.113.5");
});
