import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { resolveRange } from "@/lib/analytics/bucket.js";
import { getRangeReport, getTodaySummary } from "@/lib/analytics/service.js";

// GET /api/v1/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD
export const GET = clinicRoute("analytics.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const range = resolveRange(sp.get("from") || "", sp.get("to") || "");
  if (!range.ok) throw badRequest("invalid_range", range.message);
  const [today, report] = await Promise.all([getTodaySummary(ctx.clinicId), getRangeReport(ctx.clinicId, range.from, range.to)]);
  return json({ ok: true, today, report });
});
