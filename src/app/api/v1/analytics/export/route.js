import { badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { buildCsv, resolveRange } from "@/lib/analytics/bucket.js";
import { REPORTS, REPORT_KEYS } from "@/lib/analytics/reports.js";
import { getRangeReport } from "@/lib/analytics/service.js";

// GET /api/v1/analytics/export?report=daily|methods|tests|doctors|newreturning&from=&to=
export const GET = clinicRoute("analytics.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const key = sp.get("report") || "daily";
  if (!REPORT_KEYS.includes(key)) throw badRequest("invalid_report", "রিপোর্টের ধরন ঠিক নয়");
  const range = resolveRange(sp.get("from") || "", sp.get("to") || "");
  if (!range.ok) throw badRequest("invalid_range", range.message);

  const report = await getRangeReport(ctx.clinicId, range.from, range.to);
  const def = REPORTS[key];
  const body = buildCsv(def.header, def.rows(report));
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="analytics-${key}-${range.from}_${range.to}.csv"`,
    },
  });
});
