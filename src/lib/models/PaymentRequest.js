import mongoose from "mongoose";

const PaymentRequestSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: "Clinic", required: true },
    clinicName: { type: String, trim: true, default: "" },
    requestType: { type: String, enum: ["plan_renew", "bill_topup"], default: "plan_renew" },
    extraBills: { type: Number, default: 0, min: 0 },
    plan: { type: String, trim: true, default: "basic" },
    amountBdt: { type: Number, required: true, min: 0 },
    months: { type: Number, default: 1, min: 1, max: 24 },
    method: { type: String, enum: ["bkash", "nagad", "bank", "cash"], default: "bkash" },
    senderPhone: { type: String, trim: true, required: true },
    trxId: { type: String, trim: true, required: true },
    note: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    reviewedBy: { type: String, default: "" },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

PaymentRequestSchema.index({ clinicId: 1, createdAt: -1 });
PaymentRequestSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.PaymentRequest || mongoose.model("PaymentRequest", PaymentRequestSchema);
