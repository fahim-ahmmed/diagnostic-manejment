// লগইন রেট-লিমিট ও লকআউটের লজিক (Pure; DB নেই)।
// স্টোর ইন্টারফেস: { get(key), set(key, state, expireAtMs), delete(key) } (সব async)।
// দুই স্তর: মেমরি (দ্রুত, প্রতি প্রসেসে সঠিক) + Mongo (রিস্টার্ট/একাধিক ইনস্ট্যান্সে টিকে থাকে)। docs/SECURITY.md দেখুন।

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

/** ক্রমান্বয়ে বাড়া লক: প্রথমবার baseLockMs, পরেরবার দ্বিগুণ... maxLockMs পর্যন্ত */
export const LOGIN_POLICIES = {
  // একই IP + একই ইমেইল: ব্রুট ফোর্সের মূল বাধা
  ipEmail: { maxFailures: 5, windowMs: 15 * MIN, baseLockMs: 15 * MIN, maxLockMs: 24 * HOUR, levelDecayMs: 24 * HOUR },
  // শুধু ইমেইল (বিভিন্ন IP থেকে আক্রমণ): উঁচু সীমা, নইলে অন্যকে লক করিয়ে দেওয়া সহজ হত
  email: { maxFailures: 20, windowMs: 15 * MIN, baseLockMs: 15 * MIN, maxLockMs: 2 * HOUR, levelDecayMs: 6 * HOUR },
  // শুধু IP (অনেক ইমেইল ঘুরিয়ে চেষ্টা)
  ip: { maxFailures: 40, windowMs: 15 * MIN, baseLockMs: 15 * MIN, maxLockMs: 6 * HOUR, levelDecayMs: 6 * HOUR },
};

/** সাধারণ কাজের জন্য (এক্সপোর্ট, পাসওয়ার্ড রিসেট): window এর মধ্যে max বার, তারপর window শেষ পর্যন্ত লক */
export function simplePolicy(max, windowMs) {
  return { maxFailures: max, windowMs, baseLockMs: windowMs, maxLockMs: windowMs, levelDecayMs: windowMs };
}

export function emptyState() {
  return { failures: 0, windowStart: null, lockedUntil: 0, lockLevel: 0, lastFailureAt: 0 };
}

/** এখন কি ব্লক? */
export function checkState(state, now = Date.now()) {
  if (state && state.lockedUntil > now) {
    return { allowed: false, retryAfterMs: state.lockedUntil - now };
  }
  return { allowed: true, retryAfterMs: 0 };
}

/** একটা ব্যর্থ চেষ্টা নথিভুক্ত করে নতুন state ফেরত দেয় (ইনপুট বদলায় না) */
export function registerFailure(prev, now, policy) {
  const s = { ...emptyState(), ...(prev || {}) };

  // লক চলাকালীন আসা চেষ্টা লক বাড়ায় না
  if (s.lockedUntil > now) return s;

  // লকের স্তর নামে: শেষ ব্যর্থতা বা শেষ লক (যেটা পরে) থেকে levelDecayMs পার হলে
  if (s.lockLevel > 0 && now - Math.max(s.lastFailureAt, s.lockedUntil) > policy.levelDecayMs) s.lockLevel = 0;
  if (s.windowStart == null || now - s.windowStart > policy.windowMs) {
    s.windowStart = now;
    s.failures = 0;
  }
  s.failures += 1;
  s.lastFailureAt = now;

  if (s.failures >= policy.maxFailures) {
    s.lockLevel += 1;
    const lock = Math.min(policy.baseLockMs * 2 ** (s.lockLevel - 1), policy.maxLockMs);
    s.lockedUntil = now + lock;
    s.failures = 0;
    s.windowStart = now;
  }
  return s;
}

/** Mongo TTL এর জন্য: কখন এই state আর দরকার নেই */
export function stateExpiry(state, policy) {
  return Math.max(
    state.lockedUntil || 0,
    (state.windowStart ?? 0) + policy.windowMs,
    state.lockLevel > 0 ? Math.max(state.lastFailureAt || 0, state.lockedUntil || 0) + policy.levelDecayMs : 0
  );
}

/** সীমিত আকারের মেমরি স্টোর (পুরনো এন্ট্রি আগে ফেলে; আক্রমণকারী random ইমেইলে মেমরি ভরাতে পারবে না) */
export function createMemoryStore({ maxEntries = 10_000, now = () => Date.now() } = {}) {
  const map = new Map();
  function prune() {
    const t = now();
    for (const [k, v] of map) if (v.expireAt <= t) map.delete(k);
    while (map.size > maxEntries) map.delete(map.keys().next().value); // Map ঢোকানোর ক্রম ধরে রাখে
  }
  return {
    async get(key) {
      const v = map.get(key);
      if (!v) return null;
      if (v.expireAt <= now()) { map.delete(key); return null; }
      return v.state;
    },
    async set(key, state, expireAt) {
      map.delete(key); // নতুন করে শেষে বসাতে
      map.set(key, { state, expireAt });
      if (map.size > maxEntries) prune();
    },
    async delete(key) { map.delete(key); },
    get size() { return map.size; },
  };
}

/**
 * লিমিটার। stores = [দ্রুত স্টোর, ..., স্থায়ী স্টোর]। রিড: প্রথম যে স্টোরে পায় (অন্যগুলো ভরে দেয়)।
 * রাইট: সব স্টোরে। স্থায়ী স্টোর ব্যর্থ হলে মেমরির ওপরই চলে (লগইন বন্ধ হয় না, লগে এরর যায়)।
 */
export function createLimiter({ stores, now = () => Date.now(), onError = () => {} }) {
  async function read(key) {
    for (let i = 0; i < stores.length; i++) {
      try {
        const s = await stores[i].get(key);
        if (s) {
          for (let j = 0; j < i; j++) {
            try { await stores[j].set(key, s, s.__exp || now() + 60_000); } catch (err) { onError(err); }
          }
          return s;
        }
      } catch (err) { onError(err); }
    }
    return null;
  }
  async function write(key, state, policy) {
    const exp = stateExpiry(state, policy);
    const withExp = { ...state, __exp: exp };
    await Promise.all(stores.map(async (st) => { try { await st.set(key, withExp, exp); } catch (err) { onError(err); } }));
  }
  async function remove(key) {
    await Promise.all(stores.map(async (st) => { try { await st.delete(key); } catch (err) { onError(err); } }));
  }

  return {
    /** items = [{ key, policy }]. কোনো একটা লকড হলে সবচেয়ে বেশি অপেক্ষা ফেরত */
    async check(items) {
      let worst = { allowed: true, retryAfterMs: 0 };
      for (const { key } of items) {
        const r = checkState(await read(key), now());
        if (!r.allowed && r.retryAfterMs > worst.retryAfterMs) worst = r;
      }
      return worst;
    },
    async fail(items) {
      const t = now();
      for (const { key, policy } of items) await write(key, registerFailure(await read(key), t, policy), policy);
    },
    async succeed(items) {
      for (const { key } of items) await remove(key);
    },
  };
}

/** লগইনের তিনটা key */
export function loginKeys({ ip, email }) {
  const e = String(email || "").trim().toLowerCase().slice(0, 254);
  const i = String(ip || "unknown").slice(0, 64);
  return {
    ipEmail: { key: `login:ipemail:${i}:${e}`, policy: LOGIN_POLICIES.ipEmail },
    email: { key: `login:email:${e}`, policy: LOGIN_POLICIES.email },
    ip: { key: `login:ip:${i}`, policy: LOGIN_POLICIES.ip },
  };
}

/**
 * ক্লায়েন্ট IP। trustProxy = true হলে শুধু প্রক্সির যোগ করা শেষ x-forwarded-for এন্ট্রি (Caddy নিজে বসায়);
 * নইলে হেডার বিশ্বাস করা হয় না (যে কেউ নকল করতে পারে) এবং সবাই "direct" বালতিতে পড়ে।
 */
export function clientIp(getHeader, { trustProxy = false } = {}) {
  if (!trustProxy) return "direct";
  const xff = getHeader("x-forwarded-for");
  if (xff) {
    const parts = String(xff).split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1].slice(0, 64);
  }
  return String(getHeader("x-real-ip") || "direct").slice(0, 64);
}
