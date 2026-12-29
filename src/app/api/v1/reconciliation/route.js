import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { listReconciliations } from "@/lib/accounts/reconciliation-service.js";

export const GET = clinicRoute("accounts.view", async (_req, ctx) => {
  const list = await listReconciliations(ctx.clinicId, 60);
  return json({ ok: true, reconciliations: list.map(serializeDoc) });
});
