// ক্লিনিক ও সুপার-অ্যাডমিন রুটের জন্য সংক্ষিপ্ত র‍্যাপার: গার্ড + ডাটাবেস সংযোগ + এরর হ্যান্ডলিং
import { apiRoute } from "../api.js";
import { connectDB } from "../db/connect.js";
import { requireClinicContext, requirePermission, requireSuperAdmin } from "./guards.js";

/** permission = "module.action"; handler(req, ctx, routeCtx) */
export function clinicRoute(permission, handler) {
  return apiRoute(async (req, routeCtx) => {
    const ctx = await requireClinicContext();
    requirePermission(ctx, permission);
    await connectDB();
    return handler(req, ctx, routeCtx);
  });
}

export function superAdminRoute(handler) {
  return apiRoute(async (req, routeCtx) => {
    const ctx = await requireSuperAdmin();
    await connectDB();
    return handler(req, ctx, routeCtx);
  });
}
