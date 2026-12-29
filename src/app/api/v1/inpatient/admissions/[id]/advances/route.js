import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { addAdvance } from "@/lib/inpatient/service.js";
import { addAdvanceSchema } from "@/lib/validators/inpatient.js";

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = addAdvanceSchema.parse(await req.json());
  const res = await addAdvance(ctx, id, data);
  return json({ ok: true, ...res }, 201);
});
