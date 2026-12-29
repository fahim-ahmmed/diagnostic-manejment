import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { commissionListQuery } from "@/lib/validators/referral.js";
import { getMonthSummary, listCommissions, listCommissionsAll } from "@/lib/referral/service.js";
import { commissionsCsv } from "@/lib/accounts/reports.js";
import { isValidMonth, todayDhaka } from "@/lib/accounts/dates.js";

export const GET = clinicRoute("referral.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const { page, ...filters } = commissionListQuery.parse(Object.fromEntries(sp));

  if (sp.get("format") === "csv") {
    const all = await listCommissionsAll(ctx.clinicId, filters);
    return new Response("\uFEFF" + commissionsCsv(all), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="commissions.csv"' },
    });
  }

  const { items, total, pages } = await listCommissions(ctx.clinicId, filters, { page });
  const month = isValidMonth(sp.get("month")) ? sp.get("month") : todayDhaka().slice(0, 7);
  const summary = await getMonthSummary(ctx.clinicId, month);
  return json({ ok: true, commissions: items.map(serializeDoc), total, pages, page, summary });
});
