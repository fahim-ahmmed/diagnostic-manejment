import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

// অনুমোদিত রিপোর্টের অপরিবর্তনীয় সংস্করণ; সংশোধন = নতুন সংস্করণ + কারণ
const LabReportVersionSchema = new mongoose.Schema(
  {
    ...tenantFields,
    labOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "LabOrder", required: true },
    version: { type: Number, required: true },
    results: [mongoose.Schema.Types.Mixed],
    note: { type: String, default: "" },
    approvedBy: String,
    approvedByName: String,
    approvedAt: Date,
    enteredByName: String,
    reason: { type: String, default: "" }, // সংশোধনের কারণ (সংস্করণ ২+)
    verifyCode: { type: String, required: true },
    snapshot: {
      patient: mongoose.Schema.Types.Mixed,
      testCode: String,
      testName: String,
      invoiceNo: String,
      sampleBarcode: String,
      sampleCollectedAt: Date,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

LabReportVersionSchema.index({ clinicId: 1, labOrderId: 1, version: 1 }, { unique: true });
LabReportVersionSchema.index({ clinicId: 1, verifyCode: 1 }, { unique: true });

export default mongoose.models.LabReportVersion || mongoose.model("LabReportVersion", LabReportVersionSchema);
