import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

export const LEDGER_REASONS = ["topup", "send", "refund", "adjust"];

// ব্যালেন্সের মূল উৎস Clinic.limits.smsCredits (পরমাণবিক $inc)। এই লেজার হলো প্রতিটা বদলের ইতিহাস।
const SmsCreditLedgerSchema = new mongoose.Schema(
  {
    ...tenantFields,
    delta: { type: Number, required: true }, // + যোগ, − খরচ
    balanceAfter: { type: Number, required: true },
    reason: { type: String, enum: LEDGER_REASONS, required: true },
    smsLogId: { type: mongoose.Schema.Types.ObjectId, ref: "SmsLog" },
    note: String,
    byName: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SmsCreditLedgerSchema.index({ clinicId: 1, createdAt: -1 });
SmsCreditLedgerSchema.index({ clinicId: 1, reason: 1, createdAt: -1 });

export default mongoose.models.SmsCreditLedger || mongoose.model("SmsCreditLedger", SmsCreditLedgerSchema);
