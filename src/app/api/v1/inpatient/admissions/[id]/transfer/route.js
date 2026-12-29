import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { transferBed } from "@/lib/inpatient/service.js";
import { transferBedSchema } from "@/lib/validators/inpatient.js";

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = transferBedSchema.parse(await req.json());
  const admission = await transferBed(ctx, id, data);
  return json({ ok: true, admission });
});
