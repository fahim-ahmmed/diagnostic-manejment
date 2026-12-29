import { json } from "@/lib/api.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { recordPaymentSchema } from "@/lib/validators/subscription.js";
import { getClinicSubscription, recordPayment } from "@/lib/subscription/service.js";

export const GET = superAdminRoute(async (_req, _ctx, routeCtx) => {
  const { clinicId } = await routeCtx.params;
  const { history } = await getClinicSubscription(clinicId);
  return json({ ok: true, payments: history });
});

// পেমেন্ট রেকর্ড + নবায়ন। amount পয়সায়। months অথবা periodStart+periodEnd।
export const POST = superAdminRoute(async (req, ctx, routeCtx) => {
  const { clinicId } = await routeCtx.params;
  const input = recordPaymentSchema.parse(await req.json());
  const result = await recordPayment(ctx, clinicId, input);
  return json({ ok: true, ...result }, 201);
});
