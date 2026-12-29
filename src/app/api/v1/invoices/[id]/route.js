import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { getInvoiceDetail } from "@/lib/billing/queries.js";

export const GET = clinicRoute("billing.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  return json({ ok: true, ...(await getInvoiceDetail(ctx.clinicId, id)) });
});
