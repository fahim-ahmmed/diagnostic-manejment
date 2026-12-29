import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { admitPatient, listAdmissions } from "@/lib/inpatient/service.js";
import { createAdmissionSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.view" }, async (req, ctx) => {
  const sp = req.nextUrl.searchParams;
  const res = await listAdmissions(ctx.clinicId, {
    status: sp.get("status") || undefined,
    q: sp.get("q") || undefined,
    page: sp.get("page") || 1,
    limit: sp.get("limit") || 50,
  });
  return json({ ok: true, ...res });
});

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.write" }, async (req, ctx) => {
  const data = createAdmissionSchema.parse(await req.json());
  const admission = await admitPatient(ctx, data);
  return json({ ok: true, admission }, 201);
});
