import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeForAudit } from "../../src/lib/audit-sanitize.js";
import { registerTemplateDefault, getTemplateDefault, isTemplateType, TEMPLATE_TYPES } from "../../src/lib/templates/registry.js";
import { assertValidSettingsKey, assertValidSettingsValues } from "../../src/lib/settings/keys.js";

test("অডিট sanitize: স্পর্শকাতর ও বড় ফিল্ড বাদ", () => {
  const out = sanitizeForAudit({
    name: "A", photo: "data:image/png;base64,AAAA", password: "x", token: "t", __v: 3,
    nested: { logo: "big", ok: 1 }, long: "x".repeat(600), when: new Date("2026-12-05T00:00:00Z"),
    oid: { toHexString: () => "abc123" }, list: [1, 2],
  });
  assert.equal(out.name, "A");
  assert.ok(!("photo" in out) && !("password" in out) && !("token" in out) && !("__v" in out));
  assert.deepEqual(out.nested, { ok: 1 });
  assert.equal(out.long.length, 501);
  assert.equal(out.when, "2026-12-05T00:00:00.000Z");
  assert.equal(out.oid, "abc123");
  assert.deepEqual(out.list, [1, 2]);
  assert.equal(sanitizeForAudit(null), null);
  assert.equal(sanitizeForAudit(undefined), null);
});

test("অডিট sanitize: গভীরতা সীমা", () => {
  let deep = { v: 1 };
  for (let i = 0; i < 10; i++) deep = { child: deep };
  assert.match(JSON.stringify(sanitizeForAudit(deep)), /depth-limit/);
});

test("টেমপ্লেট রেজিস্ট্রি", () => {
  assert.deepEqual(TEMPLATE_TYPES, ["invoice", "labReport", "appointmentSlip", "discharge"]);
  registerTemplateDefault("invoice", { title: "Invoice", copies: ["customer", "office"] });
  const d = getTemplateDefault("invoice");
  assert.equal(d.title, "Invoice");
  d.title = "changed"; // কপি, আসল বদলায় না
  assert.equal(getTemplateDefault("invoice").title, "Invoice");
  assert.deepEqual(getTemplateDefault("discharge"), {});
  assert.throws(() => registerTemplateDefault("nope", {}), /অজানা/);
  assert.equal(isTemplateType("labReport"), true);
  assert.equal(isTemplateType("x"), false);
});

test("মডিউল সেটিংস key/মান যাচাই", () => {
  assert.equal(assertValidSettingsKey("billing"), "billing");
  assert.throws(() => assertValidSettingsKey("Billing"));
  assert.throws(() => assertValidSettingsKey("a.b"));
  assert.throws(() => assertValidSettingsKey("$set"));
  assert.doesNotThrow(() => assertValidSettingsValues({ maxDiscountPercent: 20, printCopies: ["customer"] }));
  assert.throws(() => assertValidSettingsValues({ "a.b": 1 }));
  assert.throws(() => assertValidSettingsValues({ $where: 1 }));
  assert.throws(() => assertValidSettingsValues([1]));
  assert.throws(() => assertValidSettingsValues(null));
});
