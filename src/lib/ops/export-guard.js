// এক্সপোর্টের হার-সীমা: প্রতি ক্লিনিকে ১০ মিনিটে সর্বোচ্চ ৩ বার (server-only)
import { getLimiter } from "../security/limiter.js";
import { simplePolicy } from "../security/rate-limit.js";
import { AppError } from "../errors.js";

const POLICY = simplePolicy(3, 10 * 60 * 1000);

export async function takeExportSlot(clinicId) {
  const limiter = getLimiter();
  const items = [{ key: `export:${clinicId}`, policy: POLICY }];
  const r = await limiter.check(items);
  if (!r.allowed) {
    throw new AppError(429, "export_rate_limited", `বারবার এক্সপোর্ট করা যাচ্ছে না, ${Math.ceil(r.retryAfterMs / 60000)} মিনিট পরে চেষ্টা করুন`);
  }
  await limiter.fail(items); // প্রতিটা শুরুই একটা "চেষ্টা"
}
