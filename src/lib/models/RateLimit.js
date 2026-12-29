import mongoose from "mongoose";

// লগইন/এক্সপোর্ট রেট-লিমিটের স্থায়ী স্টোর (src/lib/security/rate-limit-mongo.js)। গ্লোবাল, tenant ডেটা নয়।
// expireAt এ TTL ইনডেক্স: মেয়াদ শেষে MongoDB নিজেই মুছে দেয়।
const RateLimitSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    state: { type: mongoose.Schema.Types.Mixed, required: true },
    expireAt: { type: Date, required: true },
  },
  { collection: "ratelimits" }
);

RateLimitSchema.index({ key: 1 }, { unique: true });
RateLimitSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.RateLimit || mongoose.model("RateLimit", RateLimitSchema);
