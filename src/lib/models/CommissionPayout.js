import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const CommissionPayoutSchema = new Schema(
  {
    ...tenantFields,
    referrerId: { type: Schema.Types.ObjectId, ref: "Referrer", required: true },
    referrerName: { type: String, default: "" },
    amount: { type: Number, required: true }, // নেট পরিশোধ = gross − deductions
    gross: { type: Number, default: 0 },
    deductions: { type: Number, default: 0 },
    method: { type: String, enum: ["cash", "bkash", "nagad", "card", "bank"], default: "cash" },
    note: { type: String, default: "" },
    date: { type: String, required: true }, // ঢাকা YYYY-MM-DD
    commissionIds: [{ type: Schema.Types.ObjectId }],
    recoveries: [new Schema({ commissionId: Schema.Types.ObjectId, recoveryId: Schema.Types.ObjectId, kind: String, amount: Number }, { _id: false })],
    paidByName: { type: String, default: "" },
  },
  { timestamps: true }
);

CommissionPayoutSchema.index({ clinicId: 1, referrerId: 1, date: -1 });
CommissionPayoutSchema.index({ clinicId: 1, date: -1 });

export default mongoose.models.CommissionPayout || mongoose.model("CommissionPayout", CommissionPayoutSchema);
