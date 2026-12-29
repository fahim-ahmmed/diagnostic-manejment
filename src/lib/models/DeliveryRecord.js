import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const BabySchema = new Schema(
  {
    gender: { type: String, enum: ["male", "female", "other"], required: true },
    weightGrams: { type: Number, min: 0, default: 0 },
    condition: { type: String, default: "" },
    outcome: { type: String, enum: ["live", "stillbirth"], default: "live" },
    apgar1: { type: String, default: "" },
    apgar5: { type: String, default: "" },
    birthTime: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { _id: true }
);

const ExtraChargeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 }, // paisa
    qty: { type: Number, default: 1, min: 1 },
  },
  { _id: false }
);

const DeliveryRecordSchema = new Schema(
  {
    ...tenantFields,
    admissionId: { type: Schema.Types.ObjectId, ref: "Admission", required: true },
    admissionNo: { type: String, default: "" },
    patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    mother: {
      patientNo: { type: String, default: "" },
      name: { type: String, required: true },
      age: { type: Number, default: 0 },
      ageUnit: { type: String, default: "year" },
      phone: { type: String, default: "" },
      address: { type: String, default: "" },
      guardianName: { type: String, default: "" },
    },
    type: { type: String, enum: ["normal", "c_section"], required: true },
    deliveredAt: { type: Date, required: true },
    date: { type: String, required: true }, // Asia/Dhaka YYYY-MM-DD
    doctorId: { type: Schema.Types.ObjectId, ref: "Doctor", default: null },
    doctorName: { type: String, default: "" },
    assistantName: { type: String, default: "" },
    anaesthetistName: { type: String, default: "" },
    motherCondition: { type: String, default: "" },
    complications: { type: String, default: "" },
    babies: { type: [BabySchema], default: [] },
    packageName: { type: String, default: "" },
    packagePrice: { type: Number, default: 0, min: 0 }, // paisa
    extraCharges: { type: [ExtraChargeSchema], default: [] },
    billedToAdmission: { type: Boolean, default: false },
    note: { type: String, default: "" },
    createdBy: { type: String, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true }
);

DeliveryRecordSchema.index({ clinicId: 1, admissionId: 1 });
DeliveryRecordSchema.index({ clinicId: 1, date: -1 });

export default mongoose.models.DeliveryRecord || mongoose.model("DeliveryRecord", DeliveryRecordSchema);
