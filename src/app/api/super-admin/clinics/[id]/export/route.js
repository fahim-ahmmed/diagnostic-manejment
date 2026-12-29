// সুপার-অ্যাডমিনের জন্য যেকোনো ক্লিনিকের ডেটা এক্সপোর্ট (ZIP স্ট্রিম, অডিটেড)
import { assertObjectId } from "@/lib/ids.js";
import { notFound } from "@/lib/errors.js";
import Clinic from "@/lib/models/Clinic.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { streamClinicExport } from "@/lib/ops/export-service.js";
import { takeExportSlot } from "@/lib/ops/export-guard.js";
import { zipResponse } from "@/lib/ops/export-response.js";


export const GET = superAdminRoute(async (_req, ctx, routeCtx) => {
  const { id } = await routeCtx.params;
  assertObjectId(id, "clinic_not_found");
  const doc = await Clinic.findById(id).select("name slug").lean();
  if (!doc) throw notFound("clinic_not_found");
  const clinic = { id: String(doc._id), name: doc.name, slug: doc.slug };

  await takeExportSlot(clinic.id);
  const auditCtx = { clinicId: clinic.id, user: ctx.user, role: "super_admin" };
  return zipResponse(streamClinicExport(auditCtx, clinic, { by: `super_admin:${ctx.user.email}` }), clinic.slug);
});
