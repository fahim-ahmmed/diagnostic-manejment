// settings.manage ভিত্তিক বিলিং রুটের গার্ড: সেশন → clinicId মিল → requireModule(billing) → requirePermission
// (settings.* পারমিশনের নিজের কোনো মডিউল নেই, তাই clinicRoute এ মডিউল-বন্ধ চেক ঢোকে না; এখানে স্পষ্টভাবে বসানো)
import { apiRoute } from "../api.js";
import { connectDB } from "../db/connect.js";
import { requireClinicContext, requireModule, requirePermission } from "../tenant/guards.js";

export function billingGuardedRoute(permission, handler) {
  return apiRoute(async (req, routeCtx) => {
    const ctx = await requireClinicContext();
    requireModule(ctx, "billing");
    requirePermission(ctx, permission);
    await connectDB();
    return handler(req, ctx, routeCtx);
  });
}
