import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import SmsLog from "@/lib/models/SmsLog.js";
import { smsLogQuerySchema } from "@/lib/validators/sms.js";
import { buildSmsLogFilter, SMS_PAGE_SIZE } from "@/lib/sms/query.js";
import { getBalance } from "@/lib/sms/credits.js";
import { serializeDoc } from "@/lib/serialize.js";

// GET /api/v1/sms?status=&template=&to=&from=&toDate=&page=  → লগ + ক্রেডিট ব্যালেন্স
export const GET = clinicRoute("sms.view", async (req, ctx) => {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const q = smsLogQuerySchema.parse(sp);
  const filter = buildSmsLogFilter(q);
  const logs = scoped(SmsLog, ctx.clinicId);
  const [docs, total, balance] = await Promise.all([
    logs.find(filter).sort({ createdAt: -1, _id: -1 }).skip((q.page - 1) * SMS_PAGE_SIZE).limit(SMS_PAGE_SIZE).lean(),
    logs.countDocuments(filter),
    getBalance(ctx.clinicId),
  ]);
  return json({
    ok: true,
    balance,
    logs: docs.map(serializeDoc),
    total,
    page: q.page,
    pages: Math.max(1, Math.ceil(total / SMS_PAGE_SIZE)),
  });
});
