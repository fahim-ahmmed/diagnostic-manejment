import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";
import { PAYMENT_METHODS } from "../billing/constants.js";

const PaymentSchema = new mongoose.Schema(
  {
    ...tenantFields,
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
    type: { type: String, enum: ["payment", "refund"], required: true },
    amount: { type: Number, required: true, min: 1 }, // পয়সা, সবসময় ধনাত্মক (রিফান্ড হলে type=refund)
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    txnRef: { type: String, default: "" },
    note: { type: String, default: "" },
    receivedBy: String,
    receivedByName: String,
    date: { type: String, required: true }, // ঢাকার তারিখ
    counterId: { type: String },
    idempotencyKey: { type: String },
  },
  { timestamps: true }
);

PaymentSchema.index({ clinicId: 1, invoiceId: 1, createdAt: 1 });
PaymentSchema.index({ clinicId: 1, date: 1, method: 1 });
PaymentSchema.index(
  { clinicId: 1, invoiceId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export default mongoose.models.Payment || mongoose.model("Payment", PaymentSchema);
