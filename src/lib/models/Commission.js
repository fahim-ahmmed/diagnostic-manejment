import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

// recovery = এই কমিশন থেকে উদ্ভূত "কেটে নেওয়ার" দাবি, যা পরবর্তী পেআউটে নেট হয়:
//  - clawback: paid কমিশনের ইনভয়েস বাতিল/রিফান্ড হলে ফেরতযোগ্য অঙ্ক (রেফারারের কাছ থেকে)
//  - discount_doctor: ডিসকাউন্ট-ডাক্তার ≠ রেফারার হলে ওই ডাক্তারের বহনযোগ্য অংশ (ডাক্তারের নিজের পেআউট থেকে)
const RecoverySchema = new Schema(
  {
    kind: { type: String, enum: ["clawback", "discount_doctor"], required: true },
    doctorId: { type: String },
    doctorName: { type: String },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ["pending", "settled", "void"], default: "pending" },
    payoutId: { type: Schema.Types.ObjectId },
    settledAt: { type: Date },
    note: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const CommissionSchema = new Schema(
  {
    ...tenantFields,
    invoiceId: { type: Schema.Types.ObjectId, required: true },
    invoiceNo: { type: String, default: "" },
    invoiceTotal: { type: Number, default: 0 },
    referrerId: { type: Schema.Types.ObjectId, ref: "Referrer", required: true },
    referrerName: { type: String, default: "" },
    referrerType: { type: String, default: "" },
    referrerDoctorId: { type: String },

    base: { type: Number, default: 0 }, // কমিশনের ভিত্তি (net/gross নীতি অনুযায়ী)
    grossAmount: { type: Number, default: 0 }, // কর্তনের আগে
    discountDeduction: { type: Number, default: 0 }, // এই রেফারারের কমিশন থেকে কাটা (রেফারারই ডিসকাউন্ট-ডাক্তার হলে)
    amount: { type: Number, default: 0 }, // grossAmount − discountDeduction (ঋণাত্মক হতে পারে)
    adjustment: { type: Number, default: 0 }, // রিফান্ড-সমন্বয় (≤ 0); চূড়ান্ত = amount + adjustment
    refunds: [new Schema({ paymentId: String, amount: Number, at: Date }, { _id: false })],

    discountDoctorId: { type: String }, // ডিসকাউন্ট যে ডাক্তারের নামে (রেফারারের চেয়ে ভিন্ন হতে পারে)
    discountDoctorName: { type: String, default: "" },
    discountAmount: { type: Number, default: 0 },
    discountShare: { type: Number, default: 0 }, // ডাক্তার-বহনযোগ্য অংশ

    items: { type: [Schema.Types.Mixed], default: [] }, // প্রতি আইটেমের হিসাব (অডিট/স্টেটমেন্ট)
    policy: { type: Schema.Types.Mixed, default: {} }, // তৈরির সময়ের নীতি
    ruleSnapshot: { type: Schema.Types.Mixed, default: {} }, // তৈরির সময়ের রুল
    warnings: { type: [String], default: [] },

    status: { type: String, enum: ["due", "paid", "void"], default: "due" },
    payoutId: { type: Schema.Types.ObjectId },
    paidAt: { type: Date },
    paidAmount: { type: Number }, // পেআউটের সময় চূড়ান্ত পরিমাণ
    voidReason: { type: String },
    voidedAt: { type: Date },
    cancelledAt: { type: Date },
    recoveries: { type: [RecoverySchema], default: [] },
    date: { type: String, required: true }, // ইনভয়েসের ঢাকা-তারিখ YYYY-MM-DD
  },
  { timestamps: true }
);

// ইনভয়েস প্রতি একটাই কমিশন: handler idempotent রাখার ভিত্তি
CommissionSchema.index({ clinicId: 1, invoiceId: 1 }, { unique: true });
CommissionSchema.index({ clinicId: 1, referrerId: 1, status: 1, date: -1 });
CommissionSchema.index({ clinicId: 1, status: 1, date: -1 });
CommissionSchema.index({ clinicId: 1, date: -1 });
CommissionSchema.index({ clinicId: 1, discountDoctorId: 1, "recoveries.status": 1 });
CommissionSchema.index({ clinicId: 1, payoutId: 1 });

export default mongoose.models.Commission || mongoose.model("Commission", CommissionSchema);
