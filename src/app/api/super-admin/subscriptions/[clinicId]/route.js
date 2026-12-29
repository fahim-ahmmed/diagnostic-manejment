import { json } from "@/lib/api.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { getClinicSubscription } from "@/lib/subscription/service.js";

export const GET = superAdminRoute(async (_req, _ctx, routeCtx) => {
  const { clinicId } = await routeCtx.params;
  return json({ ok: true, ...(await getClinicSubscription(clinicId)) });
});
