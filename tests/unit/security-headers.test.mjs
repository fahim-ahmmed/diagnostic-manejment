import test from "node:test";
import assert from "node:assert/strict";
import { buildCsp, securityHeaderList, nextHeadersConfig } from "../../src/lib/security/headers.js";
import { checkCsrf, csrfAppliesTo } from "../../src/lib/security/csrf.js";
import { isInternalAuthorized, hostnameOnly } from "../../src/lib/security/internal-auth.js";
import { validatePassword } from "../../src/lib/security/password-policy.js";
import { generateToken, hashToken, isWellFormedToken } from "../../src/lib/security/tokens.js";

test("CSP: প্রিন্ট পেজের জন্য inline style চালু, বিপজ্জনক কিছু নেই", () => {
  const csp = buildCsp({ isDev: false });
  assert.match(csp, /style-src 'self' 'unsafe-inline'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /img-src 'self' data: blob:/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.doesNotMatch(csp, /\*/);
  assert.match(csp, /upgrade-insecure-requests/);
});

test("CSP dev: eval ও ws শুধু dev এ", () => {
  const csp = buildCsp({ isDev: true });
  assert.match(csp, /unsafe-eval/);
  assert.match(csp, /ws:/);
  assert.doesNotMatch(csp, /upgrade-insecure-requests/);
});

test("হেডার তালিকা: HSTS শুধু production এ", () => {
  const names = (isDev) => securityHeaderList({ isDev }).map((h) => h.key);
  assert.ok(names(false).includes("Strict-Transport-Security"));
  assert.ok(!names(true).includes("Strict-Transport-Security"));
  for (const k of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
    assert.ok(names(false).includes(k), k);
  }
  const cfg = nextHeadersConfig({ isDev: false });
  assert.ok(cfg.find((c) => c.source === "/api/:path*").headers[0].value.includes("no-store"));
});

test("CSRF: একই origin ঠিক, ক্রস-সাইট ব্লক, GET সবসময় ঠিক", () => {
  const host = "fahim.example.com";
  assert.equal(checkCsrf({ method: "POST", origin: "https://fahim.example.com", host }).ok, true);
  assert.equal(checkCsrf({ method: "POST", origin: "https://evil.com", host }).ok, false);
  assert.equal(checkCsrf({ method: "DELETE", origin: "https://other.example.com", host }).ok, false); // অন্য ক্লিনিকের সাবডোমেইনও ক্রস-সাইট
  assert.equal(checkCsrf({ method: "POST", origin: "null", host }).ok, false);
  assert.equal(checkCsrf({ method: "POST", origin: "garbage", host }).ok, false);
  assert.equal(checkCsrf({ method: "GET", origin: "https://evil.com", host }).ok, true);
  assert.equal(checkCsrf({ method: "POST", host, secFetchSite: "cross-site" }).ok, false);
  assert.equal(checkCsrf({ method: "POST", host, secFetchSite: "same-origin" }).ok, true);
  assert.equal(checkCsrf({ method: "POST", host }).ok, true); // curl/সার্ভার ক্লায়েন্ট
  assert.equal(checkCsrf({ method: "POST", origin: "http://localhost:3000", host: "localhost:3000" }).ok, true);
});

test("CSRF প্রযোজ্য পাথ", () => {
  assert.equal(csrfAppliesTo("/api/v1/patients"), true);
  assert.equal(csrfAppliesTo("/api/super-admin/clinics"), true);
  assert.equal(csrfAppliesTo("/api/auth/sign-in/email"), false);
  assert.equal(csrfAppliesTo("/api/internal/domain-check"), false);
  assert.equal(csrfAppliesTo("/dashboard"), false);
});

test("internal auth: সিক্রেট থাকলে হেডার/টোকেন লাগে", () => {
  const secret = "a-long-enough-secret-123";
  assert.equal(isInternalAuthorized({ secret, headerValue: secret, host: "app:3000" }), true);
  assert.equal(isInternalAuthorized({ secret, tokenParam: secret, host: "app:3000" }), true);
  assert.equal(isInternalAuthorized({ secret, headerValue: "wrong", host: "localhost" }), false);
  assert.equal(isInternalAuthorized({ secret, host: "localhost" }), false); // সিক্রেট থাকলে লোকালহোস্টও যথেষ্ট নয়
  assert.equal(isInternalAuthorized({ secret: "short", headerValue: "short", host: "x" }), false);
  assert.equal(isInternalAuthorized({ secret: "change-me-please-now-x", headerValue: "change-me-please-now-x", host: "x" }), false);
});

test("internal auth: সিক্রেট না থাকলে শুধু লোকালহোস্ট ও প্রক্সি হেডারহীন", () => {
  assert.equal(isInternalAuthorized({ secret: "", host: "localhost:3000" }), true);
  assert.equal(isInternalAuthorized({ secret: "", host: "127.0.0.1:3000" }), true);
  assert.equal(isInternalAuthorized({ secret: "", host: "localhost:3000", hasProxyHeaders: true }), false);
  assert.equal(isInternalAuthorized({ secret: "", host: "fahim.example.com" }), false);
  assert.equal(hostnameOnly("[::1]:3000"), "[::1]");
});

test("পাসওয়ার্ড নীতি", () => {
  assert.equal(validatePassword("short1").ok, false);
  assert.equal(validatePassword("password123").ok, false);
  assert.equal(validatePassword("aaaaaaaaa").ok, false);
  assert.equal(validatePassword("onlyletters").ok, false);
  assert.equal(validatePassword("12345678901").ok, false);
  assert.equal(validatePassword("rahim.uddin99", { email: "rahim.uddin@x.com" }).ok, false);
  assert.equal(validatePassword("Clinic#2026ok", { email: "a@x.com" }).ok, true);
  assert.equal(validatePassword("x".repeat(200) + "1").ok, false);
});

test("টোকেন: ফরম্যাট, হ্যাশ নির্ধারিত, আলাদা", () => {
  const a = generateToken();
  const b = generateToken();
  assert.notEqual(a, b);
  assert.ok(isWellFormedToken(a));
  assert.ok(!isWellFormedToken("short"));
  assert.ok(!isWellFormedToken(`${a}x`));
  assert.equal(hashToken(a), hashToken(a));
  assert.notEqual(hashToken(a), a);
  assert.equal(hashToken(a).length, 64);
});
