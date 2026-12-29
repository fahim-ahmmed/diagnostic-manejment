import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { deleteWard, updateWard } from "@/lib/inpatient/service.js";
import { updateWardSchema } from "@/lib/validators/inpatient.js";

export const PATCH = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.manage" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = updateWardSchema.parse(await req.json());
  const ward = await updateWard(ctx, id, data);
  return json({ ok: true, ward });
});

export const DELETE = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.manage" }, async (_req, ctx, { params }) => {
  const { id } = await params;
  await deleteWard(ctx, id);
  return json({ ok: true });
});
