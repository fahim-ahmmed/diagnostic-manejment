import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const OtBookingSchema = new Schema(
  {
    ...tenantFields,
    admissionId: { type: Schema.Types.ObjectId, ref: "Admission", required: true },
    admissionNo: { type: String, default: "" },
    patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    patient: {
      patientNo: { type: String, default: "" },
      name: { type: String, required: true },
      age: { type: Number, default: 0 },
      ageUnit: { type: String, default: "year" },
      gender: { type: String, default: "other" },
      phone: { type: String, default: "" },
    },
    date: { type: String, required: true }, // Asia/Dhaka YYYY-MM-DD
    startTime: { type: String, required: true }, // HH:MM
    endTime: { type: String, required: true }, // HH:MM
    otRoom: { type: String, default: "OT-1", trim: true },
    procedure: { type: String, required: true, trim: true },
    surgeonId: { type: Schema.Types.ObjectId, ref: "Doctor", default: null },
    surgeonName: { type: String, default: "" },
    anaesthetistName: { type: String, default: "" },
    assistantName: { type: String, default: "" },
    status: {
      type: String,
      enum: ["scheduled", "in_progress", "completed", "cancelled"],
      default: "scheduled",
    },
    chargeAmount: { type: Number, default: 0, min: 0 }, // paisa
    chargeAddedToAdmission: { type: Boolean, default: false },
    note: { type: String, default: "" },
    cancelReason: { type: String, default: "" },
    createdBy: { type: String, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true }
);

OtBookingSchema.index({ clinicId: 1, date: 1, startTime: 1 });
OtBookingSchema.index({ clinicId: 1, admissionId: 1 });
OtBookingSchema.index({ clinicId: 1, status: 1, date: 1 });

export default mongoose.models.OtBooking || mongoose.model("OtBooking", OtBookingSchema);
