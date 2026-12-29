import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

// ইনভয়েস, ল্যাব রিপোর্ট, স্লিপ, ডিসচার্জের এডিটযোগ্য টেমপ্লেট; প্রতিবার সেভে নতুন ভার্সন
const DocTemplateSchema = new mongoose.Schema(
  {
    ...tenantFields,
    type: { type: String, required: true },
    version: { type: Number, required: true },
    active: { type: Boolean, default: true },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

DocTemplateSchema.index({ clinicId: 1, type: 1, version: -1 }, { unique: true });
DocTemplateSchema.index({ clinicId: 1, type: 1, active: 1 });

export default mongoose.models.DocTemplate || mongoose.model("DocTemplate", DocTemplateSchema);
