import { json } from "@/lib/api.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { suspendSchema } from "@/lib/validators/subscription.js";
import { suspendClinic } from "@/lib/subscription/service.js";

export const POST = superAdminRoute(async (req, ctx, routeCtx) => {
  const { clinicId } = await routeCtx.params;
  const { reason } = suspendSchema.parse(await req.json());
  return json({ ok: true, ...(await suspendClinic(ctx, clinicId, reason)) });
});
