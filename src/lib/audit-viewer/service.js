// অডিট লগ পড়া (সার্ভার, শুধু-পড়া)
import { scoped } from "../db/scoped.js";
import AuditLog from "../models/AuditLog.js";
import { AUDIT_PAGE_SIZE, buildAuditFilter } from "./query.js";

export async function queryAudit(clinicId, params = {}, page = 1) {
  const filter = buildAuditFilter(params);
  const logs = scoped(AuditLog, clinicId);
  const p = Math.max(1, Number(page) || 1);
  const [rows, total] = await Promise.all([
    logs.find(filter).sort({ createdAt: -1, _id: -1 }).skip((p - 1) * AUDIT_PAGE_SIZE).limit(AUDIT_PAGE_SIZE).lean(),
    logs.countDocuments(filter),
  ]);
  return {
    page: p,
    pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    total,
    rows: rows.map((r) => ({
      id: String(r._id),
      createdAt: r.createdAt,
      userId: r.userId || "",
      userName: r.userName || "",
      role: r.role || "",
      action: r.action,
      entity: r.entity,
      entityId: r.entityId || "",
      note: r.note || "",
      before: r.before ?? null,
      after: r.after ?? null,
    })),
  };
}

export async function auditFacets(clinicId) {
  const logs = scoped(AuditLog, clinicId);
  const [actions, entities] = await Promise.all([logs.distinct("action"), logs.distinct("entity")]);
  return { actions: actions.sort(), entities: entities.sort() };
}
