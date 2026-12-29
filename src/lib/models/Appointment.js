import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";
import { APPOINTMENT_STATUSES } from "../opd/status.js";

const AppointmentSchema = new mongoose.Schema(
  {
    ...tenantFields,
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: "Patient", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD (ঢাকার তারিখ)
    slotStart: { type: String, required: true },
    slotEnd: { type: String, required: true },
    serialNo: { type: Number, required: true },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: "booked" },
    fee: { type: Number, default: 0 }, // বুকিংয়ের সময়ের ভিজিট ফি, পয়সায়
    // তালিকা দ্রুত দেখানোর জন্য নামের স্ন্যাপশট
    patientName: String,
    patientNo: String,
    patientPhone: String,
    doctorName: String,
    notes: { type: String, default: "" },
    cancelReason: { type: String, default: "" },
    source: { type: String, default: "counter" },
    statusLog: [
      new mongoose.Schema({ status: String, at: Date, by: String }, { _id: false }),
    ],
  },
  { timestamps: true }
);

AppointmentSchema.index({ clinicId: 1, date: 1, doctorId: 1, slotStart: 1, serialNo: 1 }, { unique: true });
AppointmentSchema.index({ clinicId: 1, patientId: 1, date: -1 });

export default mongoose.models.Appointment || mongoose.model("Appointment", AppointmentSchema);
