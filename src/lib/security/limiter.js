// অ্যাপের সিঙ্গেলটন লিমিটার: মেমরি + Mongo (server-only)। Mongo কানেকশন না থাকলে শুধু মেমরিতে চলে।
import { connectDB } from "../db/connect.js";
import { createLimiter, createMemoryStore } from "./rate-limit.js";
import { createMongoStore } from "./rate-limit-mongo.js";

function lazyMongoStore() {
  const inner = createMongoStore();
  const ready = async () => { await connectDB(); };
  return {
    async get(k) { await ready(); return inner.get(k); },
    async set(k, s, e) { await ready(); return inner.set(k, s, e); },
    async delete(k) { await ready(); return inner.delete(k); },
  };
}

export function getLimiter() {
  if (!globalThis.__appLimiter) {
    globalThis.__appLimiter = createLimiter({
      stores: [createMemoryStore({ maxEntries: 20_000 }), lazyMongoStore()],
      onError: (err) => console.error("[ratelimit] স্থায়ী স্টোর এরর (মেমরি স্তরে চলছে):", err?.message || err),
    });
  }
  return globalThis.__appLimiter;
}
