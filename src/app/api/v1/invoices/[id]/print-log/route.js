import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { printLogSchema } from "@/lib/validators/billing.js";
import { logPrint } from "@/lib/billing/print-service.js";

export const POST = clinicRoute("billing.print", async (req, ctx, { params }) => {
  const { id } = await params;
  const body = printLogSchema.parse(await req.json().catch(() => ({})));
  return json({ ok: true, ...(await logPrint(ctx, id, body)) }, 201);
});
