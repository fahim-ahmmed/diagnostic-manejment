import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const DoctorSchema = new mongoose.Schema(
  {
    ...tenantFields,
    name: { type: String, required: true, trim: true },
    degrees: { type: String, trim: true, default: "" },
    specialty: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    photo: { type: String, default: "" }, // ছোট ছবি (data URL, ≤২০০KB)
    visitFee: { type: Number, default: 0, min: 0 }, // পয়সায়
    schedule: [
      new mongoose.Schema(
        { day: Number, start: String, end: String, maxSerial: Number },
        { _id: false }
      ),
    ],
    leaves: [new mongoose.Schema({ date: String, reason: String }, { _id: false })],
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

DoctorSchema.index({ clinicId: 1, active: 1, sortOrder: 1, name: 1 });

export default mongoose.models.Doctor || mongoose.model("Doctor", DoctorSchema);
