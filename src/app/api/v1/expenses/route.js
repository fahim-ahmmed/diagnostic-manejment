import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { expenseQuery, expenseSchema } from "@/lib/validators/accounts.js";
import { createExpense, listExpenses, listExpensesAll } from "@/lib/accounts/service.js";
import { expensesCsv } from "@/lib/accounts/reports.js";

export const GET = clinicRoute("accounts.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const { page, ...filters } = expenseQuery.parse(Object.fromEntries(sp));
  if (sp.get("format") === "csv") {
    const all = await listExpensesAll(ctx.clinicId, filters);
    return new Response("\uFEFF" + expensesCsv(all), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="expenses.csv"' },
    });
  }
  const r = await listExpenses(ctx.clinicId, filters, page);
  return json({ ok: true, expenses: r.items.map(serializeDoc), total: r.total, pages: r.pages, sum: r.sum });
});

export const POST = clinicRoute("accounts.manage", async (req, ctx) => {
  const body = expenseSchema.parse(await req.json());
  return json({ ok: true, expense: serializeDoc(await createExpense(ctx, body)) }, 201);
});
