import { json } from "@/lib/api.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { listQuerySchema } from "@/lib/validators/subscription.js";
import { listSubscriptions } from "@/lib/subscription/service.js";

// GET ?filter=all|upcoming|overdue|grace|expired|suspended|no_expiry &q= &days=15 &page=1
export const GET = superAdminRoute(async (req) => {
  const q = listQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const result = await listSubscriptions({ filter: q.filter, q: q.q, upcomingDays: q.days, page: q.page });
  return json({ ok: true, ...result });
});
