import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const CashClosingSchema = new Schema(
  {
    ...tenantFields,
    date: { type: String, required: true }, // ঢাকা YYYY-MM-DD
    counterId: { type: String, required: true }, // কাউন্টার/ইউজার কী (cash.js counterKeyOf)
    counterLabel: { type: String, default: "" },
    expected: { type: Number, required: true }, // পেমেন্ট থেকে সার্ভারের হিসাব (পয়সা)
    counted: { type: Number, required: true, min: 0 },
    difference: { type: Number, required: true }, // counted − expected
    byName: { type: String, default: "" },
    note: { type: String, default: "" },
    status: { type: String, enum: ["closed", "reopened"], default: "closed" },
    closedAt: { type: Date },
    history: [
      new Schema(
        { action: String, by: String, byName: String, at: Date, reason: String, expected: Number, counted: Number },
        { _id: false }
      ),
    ],
  },
  { timestamps: true }
);

CashClosingSchema.index({ clinicId: 1, date: 1, counterId: 1 }, { unique: true });
CashClosingSchema.index({ clinicId: 1, date: -1, status: 1 });

export default mongoose.models.CashClosing || mongoose.model("CashClosing", CashClosingSchema);
