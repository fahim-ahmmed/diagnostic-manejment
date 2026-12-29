import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const AdvanceSchema = new Schema(
  {
    receiptNo: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 }, // integer paisa
    method: { type: String, enum: ["cash", "bkash", "nagad", "card", "bank"], default: "cash" },
    txnRef: { type: String, default: "" },
    date: { type: String, required: true }, // Asia/Dhaka YYYY-MM-DD
    note: { type: String, default: "" },
    by: { type: String, default: "" },
    byName: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ChargeSchema = new Schema(
  {
    date: { type: String, required: true }, // Asia/Dhaka YYYY-MM-DD
    type: {
      type: String,
      enum: ["bed", "doctor_visit", "nursing", "medicine", "service", "test", "delivery_package", "ot"],
      required: true,
    },
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 }, // unit price in integer paisa
    qty: { type: Number, default: 1, min: 1 },
    refType: { type: String, default: "" },
    refId: { type: String, default: "" },
    note: { type: String, default: "" },
    by: { type: String, default: "" },
    byName: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const TransferSchema = new Schema(
  {
    fromBedId: { type: Schema.Types.ObjectId, ref: "Bed", required: true },
    fromWardId: { type: Schema.Types.ObjectId, ref: "Ward", required: true },
    fromBedLabel: { type: String, default: "" },
    fromDailyCharge: { type: Number, required: true, min: 0 },
    toBedId: { type: Schema.Types.ObjectId, ref: "Bed", required: true },
    toWardId: { type: Schema.Types.ObjectId, ref: "Ward", required: true },
    toBedLabel: { type: String, default: "" },
    toDailyCharge: { type: Number, required: true, min: 0 },
    transferredAt: { type: Date, required: true },
    reason: { type: String, default: "" },
    by: { type: String, default: "" },
    byName: { type: String, default: "" },
  },
  { _id: true }
);

const AdmissionSchema = new Schema(
  {
    ...tenantFields,
    admissionNo: { type: String, required: true },
    admissionSeq: { type: Number, required: true },
    patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    patient: {
      patientNo: { type: String, default: "" },
      name: { type: String, required: true },
      age: { type: Number, default: 0 },
      ageUnit: { type: String, default: "year" },
      gender: { type: String, default: "other" },
      phone: { type: String, default: "" },
      address: { type: String, default: "" },
    },
    bedId: { type: Schema.Types.ObjectId, ref: "Bed", required: true },
    wardId: { type: Schema.Types.ObjectId, ref: "Ward", required: true },
    bedLabel: { type: String, default: "" },
    dailyCharge: { type: Number, required: true, min: 0 }, // current bed dailyCharge (paisa)
    doctorId: { type: Schema.Types.ObjectId, ref: "Doctor", required: true },
    doctorName: { type: String, default: "" },
    provisionalDiagnosis: { type: String, default: "" },
    guardian: {
      name: { type: String, default: "" },
      phone: { type: String, default: "" },
      relation: { type: String, default: "" },
    },
    admittedAt: { type: Date, required: true },
    dischargedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["admitted", "discharged", "referred", "expired", "lama"],
      default: "admitted",
    },
    advances: { type: [AdvanceSchema], default: [] },
    charges: { type: [ChargeSchema], default: [] },
    transfers: { type: [TransferSchema], default: [] },
    bedBillingMode: { type: String, enum: ["calendar_night", "per_24h"], default: "calendar_night" },
    note: { type: String, default: "" },
    dischargeNote: { type: String, default: "" },
    dischargeSummary: {
      finalDiagnosis: { type: String, default: "" },
      treatmentGiven: { type: String, default: "" },
      conditionAtDischarge: { type: String, default: "" },
      advice: { type: String, default: "" },
      followUpDate: { type: String, default: "" },
    },
    discount: {
      percent: { type: Number, default: 0 },
      amount: { type: Number, default: 0 },
      doctorId: { type: Schema.Types.ObjectId, ref: "Doctor", default: null },
      doctorName: { type: String, default: "" },
      reason: { type: String, default: "" },
    },
    finalBillSummary: {
      bedChargesTotal: { type: Number, default: 0 },
      manualChargesTotal: { type: Number, default: 0 },
      subtotal: { type: Number, default: 0 },
      discountPercent: { type: Number, default: 0 },
      discountAmount: { type: Number, default: 0 },
      taxPercent: { type: Number, default: 0 },
      taxAmount: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      advancesTotal: { type: Number, default: 0 },
      due: { type: Number, default: 0 },
      refundDue: { type: Number, default: 0 },
    },
    finalInvoiceId: { type: Schema.Types.ObjectId, default: null },
    finalInvoiceNo: { type: String, default: "" },
    createdBy: { type: String, default: "" },
    createdByName: { type: String, default: "" },
    dischargedBy: { type: String, default: "" },
    dischargedByName: { type: String, default: "" },
  },
  { timestamps: true }
);

AdmissionSchema.index({ clinicId: 1, admissionNo: 1 }, { unique: true });
AdmissionSchema.index({ clinicId: 1, status: 1, admittedAt: -1 });
AdmissionSchema.index({ clinicId: 1, patientId: 1, admittedAt: -1 });
AdmissionSchema.index({ clinicId: 1, bedId: 1, status: 1 });

export default mongoose.models.Admission || mongoose.model("Admission", AdmissionSchema);
