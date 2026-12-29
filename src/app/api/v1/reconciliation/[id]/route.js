import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { reconReasonSchema } from "@/lib/validators/accounts.js";
import { saveReconciliationReason } from "@/lib/accounts/reconciliation-service.js";

// অমিলে আবশ্যক কারণ জমা
export const PATCH = clinicRoute("accounts.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  const { reason } = reconReasonSchema.parse(await req.json());
  return json({ ok: true, reconciliation: serializeDoc(await saveReconciliationReason(ctx, id, reason)) });
});
