import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { paymentSchema } from "@/lib/validators/billing.js";
import { addPayment } from "@/lib/billing/service.js";

export const POST = clinicRoute("billing.pay", async (req, ctx, { params }) => {
  const { id } = await params;
  const body = paymentSchema.parse(await req.json());
  const { invoice, payment } = await addPayment(ctx, id, body);
  return json({ ok: true, invoice, payment }, 201);
});
