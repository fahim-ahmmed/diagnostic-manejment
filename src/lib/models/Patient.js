import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const PatientSchema = new mongoose.Schema(
  {
    ...tenantFields,
    patientNo: { type: String, required: true },
    patientSeq: { type: Number, required: true },
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 0, max: 130 },
    ageUnit: { type: String, enum: ["year", "month", "day"], default: "year" },
    gender: { type: String, enum: ["male", "female", "other"], required: true },
    phone: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    guardianName: { type: String, trim: true, default: "" },
    bloodGroup: { type: String, default: "" },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

PatientSchema.index({ clinicId: 1, patientNo: 1 }, { unique: true });
PatientSchema.index({ clinicId: 1, phone: 1 });
PatientSchema.index({ clinicId: 1, name: 1 });
PatientSchema.index({ clinicId: 1, createdAt: -1 });

export default mongoose.models.Patient || mongoose.model("Patient", PatientSchema);
