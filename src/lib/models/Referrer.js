import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const RuleSchema = new Schema(
  {
    defaultPercent: { type: Number, default: 0, min: 0, max: 100 },
    byCategory: [new Schema({ category: { type: String, required: true, trim: true }, percent: { type: Number, min: 0, max: 100, required: true } }, { _id: false })],
    byTest: [new Schema({ testId: { type: Schema.Types.ObjectId, required: true }, percent: { type: Number, min: 0, max: 100, required: true } }, { _id: false })],
    flat: [new Schema({ testId: { type: Schema.Types.ObjectId, required: true }, amount: { type: Number, min: 0, required: true } }, { _id: false })], // পয়সা
  },
  { _id: false }
);

const ReferrerSchema = new Schema(
  {
    ...tenantFields,
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: "" },
    type: { type: String, enum: ["doctor", "agent", "pro"], required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: "Doctor" }, // type=doctor হলে ঐচ্ছিক লিঙ্ক
    active: { type: Boolean, default: true },
    note: { type: String, trim: true, default: "" },
    commissionRule: { type: RuleSchema, default: () => ({}) },
  },
  { timestamps: true }
);

ReferrerSchema.index({ clinicId: 1, active: 1, name: 1 });
ReferrerSchema.index({ clinicId: 1, type: 1, name: 1 });
// একটা ডাক্তারের জন্য একটাই রেফারার রেকর্ড (doctorId থাকলে)
ReferrerSchema.index({ clinicId: 1, doctorId: 1 }, { unique: true, partialFilterExpression: { doctorId: { $type: "objectId" } } });

export default mongoose.models.Referrer || mongoose.model("Referrer", ReferrerSchema);
