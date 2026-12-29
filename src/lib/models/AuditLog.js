import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const AuditLogSchema = new mongoose.Schema(
  {
    ...tenantFields,
    userId: String,
    userName: String,
    role: String,
    action: { type: String, required: true }, // যেমন invoice.cancel, settings.update
    entity: { type: String, required: true }, // যেমন invoice, doctor
    entityId: String,
    before: mongoose.Schema.Types.Mixed,
    after: mongoose.Schema.Types.Mixed,
    note: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ clinicId: 1, createdAt: -1 });
AuditLogSchema.index({ clinicId: 1, entity: 1, entityId: 1, createdAt: -1 });
AuditLogSchema.index({ clinicId: 1, userId: 1, createdAt: -1 });

export default mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);
