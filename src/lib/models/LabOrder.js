import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";
import { LAB_STATUSES } from "../lab/status.js";

const ResultRow = new mongoose.Schema(
  {
    key: String,
    name: String,
    unit: String,
    type: String,
    value: String,
    flag: String,
    range: String,
    optional: Boolean,
  },
  { _id: false }
);

const LabOrderSchema = new mongoose.Schema(
  {
    ...tenantFields,
    invoiceId: { type: mongoose.Schema.Types.ObjectId }, // ইনভয়েস ছাড়া হাতে অর্ডারে নেই
    invoiceNo: { type: String, default: "" },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: "Patient", required: true },
    patient: {
      patientNo: String,
      name: String,
      age: Number,
      ageUnit: String,
      gender: String,
      phone: String,
    },
    testId: { type: mongoose.Schema.Types.ObjectId, ref: "Test", required: true },
    testCode: String,
    testName: String,
    status: { type: String, enum: LAB_STATUSES, default: "ordered" },
    sampleBarcode: { type: String, default: "" },
    sampleCollectedAt: Date,
    sampleCollectedBy: String,
    sampleCollectedByName: String,
    results: [ResultRow],
    resultNote: { type: String, default: "" },
    enteredBy: String,
    enteredByName: String,
    enteredAt: Date,
    approvedBy: String,
    approvedByName: String,
    approvedAt: Date,
    currentVersion: { type: Number, default: 0 },
    reopenReason: { type: String, default: "" },
    reopenedAt: Date,
    reopenedByName: String,
    deliveries: [
      new mongoose.Schema(
        { at: Date, by: String, byName: String, to: String, note: String, version: Number },
        { _id: false }
      ),
    ],
    manual: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// একই ইনভয়েসের একই টেস্টের দুটো অর্ডার নয় (হাতে অর্ডারে invoiceId নেই, তাই আংশিক ইনডেক্স)
LabOrderSchema.index(
  { clinicId: 1, invoiceId: 1, testId: 1 },
  { unique: true, partialFilterExpression: { invoiceId: { $type: "objectId" } } }
);
LabOrderSchema.index({ clinicId: 1, status: 1, createdAt: -1 });
LabOrderSchema.index({ clinicId: 1, patientId: 1, createdAt: -1 });
LabOrderSchema.index({ clinicId: 1, sampleBarcode: 1 });
LabOrderSchema.index({ clinicId: 1, invoiceId: 1 });

export default mongoose.models.LabOrder || mongoose.model("LabOrder", LabOrderSchema);
