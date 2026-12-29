import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { refundSchema } from "@/lib/validators/billing.js";
import { refundPayment } from "@/lib/billing/service.js";

export const POST = clinicRoute("billing.refund", async (req, ctx, { params }) => {
  const { id } = await params;
  const body = refundSchema.parse(await req.json());
  const { invoice, payment } = await refundPayment(ctx, id, body);
  return json({ ok: true, invoice, payment }, 201);
});
