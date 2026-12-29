import mongoose from "mongoose";

// সাবস্ক্রিপশন পেমেন্ট রেকর্ড (শুধু ম্যানুয়াল; গেটওয়ে নেই)। সুপার-অ্যাডমিন ছাড়া কেউ পড়তে/লিখতে পারে না:
// ক্লিনিকের কোনো রুট এই মডেল ছোঁয় না। Append-only: এডিট/ডিলিট API নেই।
// টাকা পয়সায় (পূর্ণসংখ্যা); periodStart/periodEnd Asia/Dhaka এর YYYY-MM-DD, শেষ দিনসহ।
export const SUBSCRIPTION_METHODS = ["cash", "bkash", "nagad", "bank", "card", "other"];

const SubscriptionPaymentSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: "Clinic", required: true },
    amount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    method: { type: String, enum: SUBSCRIPTION_METHODS, required: true },
    periodStart: { type: String, required: true },
    periodEnd: { type: String, required: true },
    txnRef: { type: String, trim: true, default: "" },
    note: { type: String, trim: true, default: "" },
    receivedBy: { type: String, required: true }, // সুপার-অ্যাডমিন ইউজার id
    receivedByName: { type: String, default: "" },
    expiresAtBefore: { type: Date }, // নবায়নের আগের মেয়াদ (অডিটের সুবিধার জন্য)
    expiresAtAfter: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SubscriptionPaymentSchema.index({ clinicId: 1, createdAt: -1 });
SubscriptionPaymentSchema.index({ clinicId: 1, periodEnd: -1 });
SubscriptionPaymentSchema.index({ createdAt: -1 });

export default mongoose.models.SubscriptionPayment || mongoose.model("SubscriptionPayment", SubscriptionPaymentSchema);
