import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { updateBed } from "@/lib/inpatient/service.js";
import { updateBedSchema } from "@/lib/validators/inpatient.js";

export const PATCH = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = updateBedSchema.parse(await req.json());
  const bed = await updateBed(ctx, id, data);
  return json({ ok: true, bed });
});
