// ফেজ ৮ রুট র‍্যাপার: গার্ড ক্রম (সেশন -> clinicId -> মডিউল ও ডিপেন্ডেন্সি -> পারমিশন)।
// মডিউল বা এর ডিপেন্ডেন্সি (যেমন delivery/ot এর জন্য inpatient) বন্ধ থাকলে 404 ফেরত দেয়।
import { apiRoute } from "../api.js";
import { connectDB } from "../db/connect.js";
import { notFound } from "../errors.js";
import { requireClinicContext, requirePermission } from "../tenant/guards.js";

/**
 * requiredModules: যে মডিউলগুলো অবশ্যই চালু থাকতে হবে (যেমন ["inpatient", "delivery"])
 * permission: "inpatient.view" | "delivery.write" | "ot.manage" | "settings.manage" ইত্যাদি
 */
export function inpatientRoute({ requiredModules = ["inpatient"], permission }, handler) {
  return apiRoute(async (req, routeCtx) => {
    const ctx = await requireClinicContext();
    for (const mod of requiredModules) {
      if (ctx.clinic?.modules?.[mod] !== true) {
        throw notFound("module_disabled", `মডিউল "${mod}" এই ক্লিনিকে চালু নেই`);
      }
    }
    requirePermission(ctx, permission);
    await connectDB();
    return handler(req, ctx, routeCtx);
  });
}

/** সার্ভার পেজের জন্য মডিউল ডিপেন্ডেন্সি যাচাই (যেমন delivery/ot পেজে inpatient চালু আছে কিনা) */
export function hasModules(clinic, requiredModules = ["inpatient"]) {
  return requiredModules.every((m) => clinic?.modules?.[m] === true);
}
