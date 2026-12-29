import { json } from "@/lib/api.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { reactivateSchema } from "@/lib/validators/subscription.js";
import { reactivateClinic } from "@/lib/subscription/service.js";

export const POST = superAdminRoute(async (req, ctx, routeCtx) => {
  const { clinicId } = await routeCtx.params;
  const { note } = reactivateSchema.parse(await req.json().catch(() => ({})));
  return json({ ok: true, ...(await reactivateClinic(ctx, clinicId, note)) });
});
