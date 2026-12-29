// ক্লিনিক অ্যাডমিন নিজের ক্লিনিকের ডেটা এক্সপোর্ট করে (ZIP/CSV, স্ট্রিম, tenant-scoped, অডিটেড)।
// ক্লিনিক শনাক্ত হয় সেশন/হোস্ট থেকে; কোনো clinicId প্যারামিটার নেওয়া হয় না।
import { clinicRoute } from "@/lib/tenant/route.js";
import { streamClinicExport } from "@/lib/ops/export-service.js";
import { takeExportSlot } from "@/lib/ops/export-guard.js";
import { zipResponse } from "@/lib/ops/export-response.js";


export const GET = clinicRoute("settings.manage", async (_req, ctx) => {
  await takeExportSlot(ctx.clinicId);
  const clinic = { id: ctx.clinic.id, name: ctx.clinic.name, slug: ctx.clinic.slug };
  const auditCtx = { clinicId: ctx.clinicId, user: ctx.user, role: ctx.role };
  return zipResponse(streamClinicExport(auditCtx, clinic, { by: ctx.user.email }), clinic.slug);
});
