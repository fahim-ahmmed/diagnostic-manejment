import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { dischargeAdmission, previewDischarge } from "@/lib/inpatient/service.js";
import { dischargeSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.view" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const preview = await previewDischarge(ctx, id, {
    dischargedAt: sp.get("dischargedAt") || undefined,
    discountPercent: Number(sp.get("discountPercent") || 0),
  });
  return json({ ok: true, ...preview });
});

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.manage" }, async (req, ctx, { params }) => {
  const { id } = await params;
  const data = dischargeSchema.parse(await req.json());
  const res = await dischargeAdmission(ctx, id, data);
  return json({ ok: true, ...res });
});
