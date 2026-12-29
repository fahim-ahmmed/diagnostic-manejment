import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { getAdmissionDetail, updateAdmission } from "@/lib/inpatient/service.js";
import { updateAdmissionSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.view" }, async (_req, ctx, { params }) => {
  const { id } = await params;
  const detail = await getAdmissionDetail(ctx.clinicId, id);
  return json({ ok: true, ...detail });
});

export const PATCH = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = updateAdmissionSchema.parse(await req.json());
  const admission = await updateAdmission(ctx, id, data);
  return json({ ok: true, admission });
});
