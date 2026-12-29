import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { queryAudit } from "@/lib/audit-viewer/service.js";

// শুধু-পড়া। GET /api/v1/audit?user=&entity=&action=&entityId=&from=&to=&page=
export const GET = clinicRoute("staff.manage", async (req, ctx) => {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const result = await queryAudit(ctx.clinicId, sp, sp.page);
  return json({ ok: true, ...result });
});
