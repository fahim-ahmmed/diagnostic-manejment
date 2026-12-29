import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { writeAudit } from "@/lib/audit.js";
import { getStaffService } from "@/lib/staff/index.js";
import { updateStaffSchema } from "@/lib/validators/staff.js";

const ACTION = { name: "staff.rename", role: "staff.role_change", deactivate: "staff.deactivate", reactivate: "staff.reactivate" };

// নাম/রোল/সক্রিয়-নিষ্ক্রিয় (শুধু এই তিনটা ফিল্ড; বাকি পাঠালে 400)
export const PATCH = clinicRoute("staff.manage", async (req, ctx, routeCtx) => {
  const { id } = await routeCtx.params;
  const patch = updateStaffSchema.parse(await req.json());
  const staff = await getStaffService();
  const result = await staff.update({ clinic: ctx.clinic, actorId: ctx.user.id, id, patch });
  for (const ev of result.events) {
    await writeAudit(ctx, {
      action: ACTION[ev], entity: "user", entityId: id,
      before: { name: result.before?.name, role: result.before?.role, active: result.before?.active },
      after: { name: result.user.name, role: result.user.role, active: result.user.active },
    });
  }
  return json({ ok: true, staff: result.user });
});
