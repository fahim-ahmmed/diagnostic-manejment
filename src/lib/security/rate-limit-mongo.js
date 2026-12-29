// রেট-লিমিটের Mongo স্টোর (server-only)। ইন্টারফেস: src/lib/security/rate-limit.js এর createLimiter এর স্টোর।
import RateLimit from "../models/RateLimit.js";

export function createMongoStore() {
  return {
    async get(key) {
      const doc = await RateLimit.findOne({ key, expireAt: { $gt: new Date() } }).lean();
      return doc ? doc.state : null;
    },
    async set(key, state, expireAtMs) {
      await RateLimit.updateOne(
        { key },
        { $set: { state, expireAt: new Date(expireAtMs) } },
        { upsert: true }
      );
    },
    async delete(key) {
      await RateLimit.deleteOne({ key });
    },
  };
}
