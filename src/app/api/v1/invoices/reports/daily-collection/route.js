import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { toCSV } from "@/lib/csv.js";
import { reportQuerySchema } from "@/lib/validators/billing.js";
import { dailyCollectionReport } from "@/lib/billing/report-service.js";
import { dailyCollectionCsv } from "@/lib/billing/reports.js";

export const GET = clinicRoute("billing.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const { from, to } = reportQuerySchema.parse({ from: sp.get("from"), to: sp.get("to") });
  const report = await dailyCollectionReport(ctx.clinicId, from, to);
  if (sp.get("format") === "csv") {
    return new Response("\ufeff" + toCSV(dailyCollectionCsv(report)), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daily-collection-${from}_${to}.csv"`,
      },
    });
  }
  return json({ ok: true, ...report });
});
