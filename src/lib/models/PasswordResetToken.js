import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

// স্টাফের পাসওয়ার্ড রিসেট লিংকের টোকেন। শুধু SHA-256 হ্যাশ থাকে, আসল টোকেন কোথাও জমা হয় না।
const PasswordResetTokenSchema = new mongoose.Schema(
  {
    ...tenantFields,
    userId: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    createdByName: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

PasswordResetTokenSchema.index({ clinicId: 1, tokenHash: 1 }, { unique: true });
PasswordResetTokenSchema.index({ clinicId: 1, userId: 1, usedAt: 1 });
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 }); // মেয়াদের ৭ দিন পর মুছে যায়

export default mongoose.models.PasswordResetToken || mongoose.model("PasswordResetToken", PasswordResetTokenSchema);
