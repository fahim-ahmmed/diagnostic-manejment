// নমুনা tenant-guarded API রুট। পরের মডিউলগুলো এই ক্রমেই গার্ড বসাবে:
// requireClinicContext -> requireModule/requirePermission -> scoped(Model, ctx.clinicId)
import { apiRoute, json } from "@/lib/api.js";
import { requireClinicContext, requirePermission } from "@/lib/tenant/guards.js";

export const GET = apiRoute(async () => {
  const ctx = await requireClinicContext();
  requirePermission(ctx, "dashboard.view");
  return json({
    ok: true,
    user: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role: ctx.role },
    clinic: { id: ctx.clinic.id, name: ctx.clinic.name, plan: ctx.clinic.plan, modules: ctx.clinic.modules },
    access: ctx.access.reason,
  });
});
