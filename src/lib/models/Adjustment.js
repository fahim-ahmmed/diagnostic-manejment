import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

// ইনভয়েস লক থাকে; বাতিল/রিফান্ড/সংশোধন এখানে কারণসহ লেখা হয় (অডিট লগের পাশাপাশি)
const AdjustmentSchema = new mongoose.Schema(
  {
    ...tenantFields,
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
    type: { type: String, enum: ["refund", "cancel", "correction"], required: true },
    amount: { type: Number, default: 0 },
    reason: { type: String, required: true },
    by: String,
    byName: String,
  },
  { timestamps: true }
);

AdjustmentSchema.index({ clinicId: 1, invoiceId: 1, createdAt: 1 });

export default mongoose.models.Adjustment || mongoose.model("Adjustment", AdjustmentSchema);
