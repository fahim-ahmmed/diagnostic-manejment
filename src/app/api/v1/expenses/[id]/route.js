import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { expenseUpdateSchema } from "@/lib/validators/accounts.js";
import { deleteExpense, updateExpense } from "@/lib/accounts/service.js";

export const PATCH = clinicRoute("accounts.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  const body = expenseUpdateSchema.parse(await req.json());
  return json({ ok: true, expense: serializeDoc(await updateExpense(ctx, id, body)) });
});

export const DELETE = clinicRoute("accounts.manage", async (_req, ctx, { params }) => {
  const { id } = await params;
  return json(await deleteExpense(ctx, id));
});
