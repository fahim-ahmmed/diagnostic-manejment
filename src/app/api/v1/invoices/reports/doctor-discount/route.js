import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { toCSV } from "@/lib/csv.js";
import { reportQuerySchema } from "@/lib/validators/billing.js";
import { doctorDiscountReport } from "@/lib/billing/report-service.js";
import { doctorDiscountCsv } from "@/lib/billing/reports.js";

export const GET = clinicRoute("billing.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const { from, to } = reportQuerySchema.parse({ from: sp.get("from"), to: sp.get("to") });
  const report = await doctorDiscountReport(ctx.clinicId, from, to);
  if (sp.get("format") === "csv") {
    return new Response("\ufeff" + toCSV(doctorDiscountCsv(report.rows)), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="doctor-discount-${from}_${to}.csv"`,
      },
    });
  }
  return json({ ok: true, ...report });
});
