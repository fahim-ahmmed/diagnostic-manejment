import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { createWard, listWards } from "@/lib/inpatient/service.js";
import { createWardSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.view" }, async (_req, ctx) => {
  const wards = await listWards(ctx.clinicId);
  return json({ ok: true, wards });
});

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.manage" }, async (req, ctx) => {
  const data = createWardSchema.parse(await req.json());
  const ward = await createWard(ctx, data);
  return json({ ok: true, ward }, 201);
});
