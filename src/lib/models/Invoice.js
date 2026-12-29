import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";
import { INVOICE_STATUSES, ITEM_TYPES } from "../billing/constants.js";

const { Schema } = mongoose;

const TestRefSchema = new Schema(
  { testId: { type: Schema.Types.ObjectId, ref: "Test" }, code: String, name: String },
  { _id: false }
);

const ItemSchema = new Schema(
  {
    type: { type: String, enum: ITEM_TYPES, required: true },
    refId: { type: Schema.Types.ObjectId }, // test/package/doctor এর id; service এ ফাঁকা থাকতে পারে
    code: { type: String, default: "" },
    name: { type: String, required: true },
    doctorName: { type: String }, // শুধু visit আইটেমে (স্ন্যাপশট)
    qty: { type: Number, default: 1, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    tests: { type: [TestRefSchema], default: [] },
  },
  { _id: false }
);

const InvoiceSchema = new Schema(
  {
    ...tenantFields,
    invoiceNo: { type: String, required: true },
    invoiceSeq: { type: Number, required: true },
    date: { type: String, required: true }, // ঢাকার তারিখ YYYY-MM-DD (ফিল্টার/রিপোর্টের জন্য)
    patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    patient: {
      patientNo: String,
      name: String,
      age: Number,
      ageUnit: String,
      gender: String,
      phone: String,
    },
    appointmentId: { type: Schema.Types.ObjectId, ref: "Appointment", default: null },
    items: { type: [ItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: {
      percent: { type: Number, default: 0 },
      amount: { type: Number, default: 0 },
      doctorId: { type: Schema.Types.ObjectId, ref: "Doctor", default: null },
      doctorName: { type: String, default: "" },
      reason: { type: String, default: "" },
      approvedBy: { type: String, default: null },
      approvedByName: { type: String, default: "" },
    },
    tax: { percent: { type: Number, default: 0 }, amount: { type: Number, default: 0 } },
    total: { type: Number, required: true, min: 0 },
    paid: { type: Number, default: 0 }, // নিট = পেমেন্ট − রিফান্ড (সবসময় payments থেকে হিসাব)
    due: { type: Number, default: 0 },
    referrer: {
      type: new Schema(
        { referrerId: { type: Schema.Types.ObjectId }, name: String, type: String },
        { _id: false }
      ),
      default: null,
    },
    status: { type: String, enum: INVOICE_STATUSES, default: "active" },
    locked: { type: Boolean, default: true }, // আইটেম/দাম তৈরির পর বদলায় না
    templateVersion: { type: Number, default: 0 },
    printCount: { type: Number, default: 0 },
    note: { type: String, default: "" },
    createdByName: String,
    cancelledAt: Date,
    cancelReason: String,
    cancelledBy: String,
    cancelledByName: String,
    // একই ক্লায়েন্ট-চাবিতে দ্বিতীয়বার সেভ হলে আগের ইনভয়েসই ফেরত আসে (দ্বৈত সাবমিট ঠেকাতে)
    idempotencyKey: { type: String },
    // অভ্যন্তরীণ: প্রতি-ইনভয়েস সংক্ষিপ্ত লক (পেমেন্ট/রিফান্ড/বাতিল সিরিয়ালাইজ করে)
    opLockToken: { type: String },
    opLockUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

InvoiceSchema.index({ clinicId: 1, invoiceNo: 1 }, { unique: true });
InvoiceSchema.index({ clinicId: 1, date: -1, invoiceSeq: -1 });
InvoiceSchema.index({ clinicId: 1, status: 1, due: 1 });
InvoiceSchema.index({ clinicId: 1, patientId: 1, createdAt: -1 });
InvoiceSchema.index({ clinicId: 1, "patient.phone": 1 });
InvoiceSchema.index({ clinicId: 1, appointmentId: 1 });
InvoiceSchema.index({ clinicId: 1, "discount.doctorId": 1, date: -1 });
InvoiceSchema.index(
  { clinicId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export default mongoose.models.Invoice || mongoose.model("Invoice", InvoiceSchema);
