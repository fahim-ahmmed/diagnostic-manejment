import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

export const SMS_STATUSES = ["queued", "sent", "failed"];

const SmsLogSchema = new mongoose.Schema(
  {
    ...tenantFields,
    to: { type: String, required: true },
    template: { type: String, default: "manual" }, // appointment_created | report_ready | due_reminder | manual
    body: { type: String, required: true },
    status: { type: String, enum: SMS_STATUSES, default: "queued" },
    providerRef: String,
    provider: String,
    cost: { type: Number, default: 0 }, // কাটা ক্রেডিট (সেগমেন্ট সংখ্যা); ব্যর্থ হলে ফেরত দিয়ে 0
    segments: { type: Number, default: 0 },
    encoding: String, // GSM | UNICODE
    error: String, // ব্যর্থতার কারণ (বাংলা)
    errorCode: String, // insufficient_credits | invalid_phone | provider_error ...
    dedupeKey: String, // ইভেন্ট রিট্রাইয়ে ডুপ্লিকেট SMS ঠেকাতে
    refType: String,
    refId: String,
    sentAt: Date,
  },
  { timestamps: true }
);

SmsLogSchema.index({ clinicId: 1, createdAt: -1 });
SmsLogSchema.index({ clinicId: 1, status: 1, createdAt: -1 });
SmsLogSchema.index({ clinicId: 1, template: 1, createdAt: -1 });
SmsLogSchema.index({ clinicId: 1, to: 1, createdAt: -1 });
SmsLogSchema.index(
  { clinicId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } }
);

export default mongoose.models.SmsLog || mongoose.model("SmsLog", SmsLogSchema);
