import { json, apiRoute } from "@/lib/api.js";
import { badRequest, forbidden, notFound } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import { hasPermission } from "@/lib/permissions.js";
import { requireClinicContext, requireModule, requirePermission } from "@/lib/tenant/guards.js";
import { reportQuery } from "@/lib/validators/accounts.js";
import { normalizeRange, todayDhaka } from "@/lib/accounts/dates.js";
import {
  loadDoctorDiscounts, loadDueList, loadIncomeExpense, loadProfitLoss, loadReferrerPayables,
} from "@/lib/accounts/service.js";
import {
  doctorDiscountsCsv, dueListCsv, incomeExpenseCsv, payablesCsv, profitLossCsv,
} from "@/lib/accounts/reports.js";

const TYPES = ["income-expense", "profit-loss", "due-list", "referrer-payables", "doctor-discounts"];

// income-expense, profit-loss, due-list → accounts মডিউল + accounts.view
// referrer-payables, doctor-discounts → referral মডিউল + (referral.view বা accounts.view)
function authorize(ctx, type) {
  if (type === "referrer-payables" || type === "doctor-discounts") {
    requireModule(ctx, "referral");
    if (!hasPermission(ctx.role, "referral.view") && !hasPermission(ctx.role, "accounts.view")) throw forbidden("permission_denied", "অনুমতি নেই: referral.view");
    return;
  }
  requirePermission(ctx, "accounts.view");
}

function defaultRange(granularity) {
  const today = todayDhaka();
  const year = Number(today.slice(0, 4));
  if (granularity === "yearly") return { defaultFrom: `${year - 4}-01-01`, defaultTo: today };
  if (granularity === "monthly") return { defaultFrom: `${year}-01-01`, defaultTo: today };
  return { defaultFrom: `${today.slice(0, 7)}-01`, defaultTo: today };
}

const csvResponse = (name, csv) =>
  new Response("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });

export const GET = apiRoute(async (req, { params }) => {
  const { type } = await params;
  if (!TYPES.includes(type)) throw notFound("report_not_found");
  const ctx = await requireClinicContext();
  authorize(ctx, type);
  await connectDB();

  const q = reportQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const range = normalizeRange({ from: q.from, to: q.to }, defaultRange(q.granularity));
  if (!range.ok) throw badRequest("invalid_range", range.message);
  const { from, to } = range;
  const csv = q.format === "csv";
  const name = `${type}-${from}_${to}`;

  switch (type) {
    case "income-expense": {
      const r = await loadIncomeExpense(ctx.clinicId, { from, to, granularity: q.granularity });
      return csv ? csvResponse(name, incomeExpenseCsv(r)) : json({ ok: true, from, to, report: r });
    }
    case "profit-loss": {
      const r = await loadProfitLoss(ctx.clinicId, { from, to });
      return csv ? csvResponse(name, profitLossCsv(r)) : json({ ok: true, from, to, report: r });
    }
    case "due-list": {
      const r = await loadDueList(ctx.clinicId);
      return csv ? csvResponse("due-list", dueListCsv(r)) : json({ ok: true, report: r });
    }
    case "referrer-payables": {
      const r = await loadReferrerPayables(ctx.clinicId);
      return csv ? csvResponse("referrer-payables", payablesCsv(r)) : json({ ok: true, report: r });
    }
    default: {
      const r = await loadDoctorDiscounts(ctx.clinicId, { from, to });
      return csv ? csvResponse(name, doctorDiscountsCsv(r)) : json({ ok: true, from, to, report: r });
    }
  }
});
