import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { cancelSchema } from "@/lib/validators/billing.js";
import { cancelInvoice } from "@/lib/billing/service.js";

export const POST = clinicRoute("billing.cancel", async (req, ctx, { params }) => {
  const { id } = await params;
  const { reason } = cancelSchema.parse(await req.json());
  return json({ ok: true, invoice: await cancelInvoice(ctx, id, reason) });
});
