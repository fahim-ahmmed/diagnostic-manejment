import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { addCharge, deleteCharge, updateCharge } from "@/lib/inpatient/service.js";
import { addChargeSchema, deleteChargeSchema, updateChargeSchema } from "@/lib/validators/inpatient.js";

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = addChargeSchema.parse(await req.json());
  const admission = await addCharge(ctx, id, data);
  return json({ ok: true, admission }, 201);
});

export const PATCH = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = updateChargeSchema.parse(await req.json());
  const admission = await updateCharge(ctx, id, data);
  return json({ ok: true, admission });
});

export const DELETE = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const { chargeId } = deleteChargeSchema.parse(await req.json());
  const admission = await deleteCharge(ctx, id, chargeId);
  return json({ ok: true, admission });
});
