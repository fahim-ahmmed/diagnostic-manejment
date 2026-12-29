import { connectDB } from "./db/connect.js";
import { scoped } from "./db/scoped.js";
import AuditLog from "./models/AuditLog.js";
import { sanitizeForAudit } from "./audit-sanitize.js";

/**
 * অডিট এন্ট্রি লেখে। ctx = requireClinicContext() এর ফলাফল (বা { clinicId, user, role })।
 * অডিট লিখতে ব্যর্থ হলে মূল কাজ থামে না (লগে এরর যায়)।
 */
export async function writeAudit(ctx, { action, entity, entityId, before, after, note } = {}) {
  try {
    if (!ctx?.clinicId || !action || !entity) throw new Error("writeAudit: clinicId, action, entity আবশ্যক");
    await connectDB();
    await scoped(AuditLog, ctx.clinicId).create({
      userId: ctx.user?.id,
      userName: ctx.user?.name,
      role: ctx.role ?? ctx.user?.role,
      action,
      entity,
      entityId: entityId ? String(entityId) : undefined,
      before: sanitizeForAudit(before),
      after: sanitizeForAudit(after),
      note,
    });
  } catch (err) {
    console.error("[audit] লেখা যায়নি:", err);
  }
}
