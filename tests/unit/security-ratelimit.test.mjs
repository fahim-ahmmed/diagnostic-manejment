import test from "node:test";
import assert from "node:assert/strict";
import {
  LOGIN_POLICIES, registerFailure, checkState, createMemoryStore, createLimiter, loginKeys, clientIp,
  stateExpiry, simplePolicy,
} from "../../src/lib/security/rate-limit.js";

const P = LOGIN_POLICIES.ipEmail; // ৫ ব্যর্থতা/১৫ মিনিট, লক ১৫ মিনিট
const MIN = 60_000;

test("৫ম ব্যর্থতায় লক, তার আগে নয়", () => {
  let s = null;
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) {
    s = registerFailure(s, t0 + i * 1000, P);
    assert.equal(checkState(s, t0 + i * 1000).allowed, true);
  }
  s = registerFailure(s, t0 + 4000, P);
  const r = checkState(s, t0 + 4001);
  assert.equal(r.allowed, false);
  assert.ok(r.retryAfterMs > 14 * MIN && r.retryAfterMs <= 15 * MIN);
});

test("লক শেষ হলে আবার অনুমতি", () => {
  let s = null;
  for (let i = 0; i < 5; i++) s = registerFailure(s, 1000 + i, P);
  assert.equal(checkState(s, 1000 + 14 * MIN).allowed, false);
  assert.equal(checkState(s, 1000 + 16 * MIN).allowed, true);
});

test("লক চলাকালীন চেষ্টা লক বাড়ায় না", () => {
  let s = null;
  for (let i = 0; i < 5; i++) s = registerFailure(s, 1000 + i, P);
  const locked = s.lockedUntil;
  s = registerFailure(s, 2000, P);
  assert.equal(s.lockedUntil, locked);
  assert.equal(s.lockLevel, 1);
});

test("পরপর লক দ্বিগুণ হয়, সর্বোচ্চে থামে", () => {
  let s = null;
  let t = 0;
  const lockLens = [];
  for (let round = 0; round < 8; round++) {
    for (let i = 0; i < 5; i++) s = registerFailure(s, t + i, P);
    lockLens.push(s.lockedUntil - (t + 4));
    t = s.lockedUntil + 1; // লক শেষ হতেই আবার ভুল
  }
  assert.equal(lockLens[0], 15 * MIN);
  assert.equal(lockLens[1], 30 * MIN);
  assert.equal(lockLens[2], 60 * MIN);
  assert.equal(lockLens.at(-1), P.maxLockMs);
});

test("window পার হলে গণনা নতুন করে; লকের স্তর ২৪ ঘণ্টা পর নামে", () => {
  let s = null;
  for (let i = 0; i < 4; i++) s = registerFailure(s, i, P);
  s = registerFailure(s, 16 * MIN, P); // window পেরিয়ে গেছে
  assert.equal(s.failures, 1);
  assert.equal(checkState(s, 16 * MIN).allowed, true);

  let l = null;
  for (let i = 0; i < 5; i++) l = registerFailure(l, i, P);
  assert.equal(l.lockLevel, 1);
  const later = l.lockedUntil + 25 * 60 * MIN;
  l = registerFailure(l, later, P);
  assert.equal(l.lockLevel, 0);
});

test("ইনপুট state বদলায় না (immutable)", () => {
  const s0 = Object.freeze({ failures: 1, windowStart: 5, lockedUntil: 0, lockLevel: 0, lastFailureAt: 5 });
  const s1 = registerFailure(s0, 10, P);
  assert.equal(s0.failures, 1);
  assert.equal(s1.failures, 2);
});

test("মেমরি স্টোর: সীমা ও মেয়াদ", async () => {
  let t = 1000;
  const st = createMemoryStore({ maxEntries: 3, now: () => t });
  for (let i = 0; i < 5; i++) await st.set(`k${i}`, { i }, 99999);
  assert.equal(st.size, 3);
  assert.equal(await st.get("k0"), null); // পুরনো বাদ
  assert.deepEqual(await st.get("k4"), { i: 4 });
  t = 100000;
  assert.equal(await st.get("k4"), null); // মেয়াদ শেষ
});

test("limiter: ব্যর্থতা জমে লক, সফল হলে রিসেট", async () => {
  let t = 10_000;
  const limiter = createLimiter({ stores: [createMemoryStore({ now: () => t })], now: () => t });
  const k = loginKeys({ ip: "1.2.3.4", email: "A@x.com" });
  const items = [k.ipEmail, k.email, k.ip];
  for (let i = 0; i < 5; i++) {
    assert.equal((await limiter.check(items)).allowed, true);
    await limiter.fail(items);
    t += 1000;
  }
  const r = await limiter.check(items);
  assert.equal(r.allowed, false);
  assert.ok(r.retryAfterMs > 0);

  // অন্য IP থেকে একই ইমেইল: ipEmail আলাদা, তাই এখনও চলে (email key এর সীমা অনেক উঁচু)
  const other = loginKeys({ ip: "9.9.9.9", email: "a@x.com" });
  assert.equal((await limiter.check([other.ipEmail, other.email, other.ip])).allowed, true);

  // সফল লগইন ipEmail ও email রিসেট করে
  t += 16 * 60_000;
  await limiter.fail(items);
  await limiter.succeed([k.ipEmail, k.email]);
  assert.equal((await limiter.check([k.ipEmail, k.email])).allowed, true);
});

test("limiter: স্থায়ী স্টোর থেকে লক পড়ে (রিস্টার্টের পর)", async () => {
  const t = 50_000;
  const clock = () => t;
  const persistent = createMemoryStore({ now: clock });
  const l1 = createLimiter({ stores: [createMemoryStore({ now: clock }), persistent], now: clock });
  const k = loginKeys({ ip: "1.1.1.1", email: "b@x.com" });
  for (let i = 0; i < 5; i++) await l1.fail([k.ipEmail]);
  // নতুন প্রসেস: ফাঁকা মেমরি, একই স্থায়ী স্টোর
  const l2 = createLimiter({ stores: [createMemoryStore({ now: clock }), persistent], now: clock });
  assert.equal((await l2.check([k.ipEmail])).allowed, false);
});

test("limiter: স্টোর এরর হলেও লগইন চলে (fail-open, এরর রিপোর্ট হয়)", async () => {
  const broken = { get: async () => { throw new Error("db down"); }, set: async () => { throw new Error("db down"); }, delete: async () => {} };
  const errors = [];
  const limiter = createLimiter({ stores: [createMemoryStore(), broken], onError: (e) => errors.push(e) });
  const k = loginKeys({ ip: "z", email: "c@x.com" });
  assert.equal((await limiter.check([k.ipEmail])).allowed, true);
  for (let i = 0; i < 5; i++) await limiter.fail([k.ipEmail]);
  assert.equal((await limiter.check([k.ipEmail])).allowed, false); // মেমরি স্তর তবুও লক ধরে
  assert.ok(errors.length > 0);
});

test("simplePolicy", () => {
  const p = simplePolicy(3, 60_000);
  let s = null;
  for (let i = 0; i < 3; i++) s = registerFailure(s, i, p);
  assert.equal(checkState(s, 10).allowed, false);
  assert.ok(stateExpiry(s, p) >= s.lockedUntil);
});

test("clientIp: proxy বিশ্বাস না করলে হেডার উপেক্ষা", () => {
  const h = (m) => (k) => m[k];
  assert.equal(clientIp(h({ "x-forwarded-for": "6.6.6.6" }), { trustProxy: false }), "direct");
  assert.equal(clientIp(h({ "x-forwarded-for": "6.6.6.6, 10.0.0.1" }), { trustProxy: true }), "10.0.0.1");
  assert.equal(clientIp(h({ "x-real-ip": "7.7.7.7" }), { trustProxy: true }), "7.7.7.7");
  assert.equal(clientIp(h({}), { trustProxy: true }), "direct");
});

test("loginKeys: ইমেইল ছোট হাতের ও দৈর্ঘ্য সীমিত", () => {
  const k = loginKeys({ ip: "1.1.1.1", email: "  Ab@X.COM " });
  assert.equal(k.email.key, "login:email:ab@x.com");
  assert.ok(loginKeys({ ip: "x", email: "a".repeat(1000) }).email.key.length < 300);
});
