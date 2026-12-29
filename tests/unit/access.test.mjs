import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClinicAccess } from "../../src/lib/tenant/access.js";

const day = 86400000;
const now = new Date("2026-12-04T00:00:00Z");

test("missing clinic", () => {
  assert.equal(evaluateClinicAccess(null, now).allowed, false);
});

test("suspended is blocked", () => {
  assert.equal(evaluateClinicAccess({ status: "suspended" }, now).reason, "suspended");
});

test("active with no expiry is ok", () => {
  assert.equal(evaluateClinicAccess({ status: "active" }, now).reason, "ok");
});

test("before expiry is ok", () => {
  const c = { status: "active", subscription: { expiresAt: new Date(now.getTime() + day), graceDays: 7 } };
  assert.equal(evaluateClinicAccess(c, now).reason, "ok");
});

test("after expiry but inside grace is allowed", () => {
  const c = { status: "active", subscription: { expiresAt: new Date(now.getTime() - 2 * day), graceDays: 7 } };
  const r = evaluateClinicAccess(c, now);
  assert.equal(r.allowed, true);
  assert.equal(r.reason, "grace");
});

test("after grace is blocked", () => {
  const c = { status: "trial", subscription: { expiresAt: new Date(now.getTime() - 10 * day), graceDays: 7 } };
  const r = evaluateClinicAccess(c, now);
  assert.equal(r.allowed, false);
  assert.equal(r.reason, "expired");
});
