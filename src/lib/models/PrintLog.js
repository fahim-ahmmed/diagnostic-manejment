import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const PrintLogSchema = new mongoose.Schema(
  {
    ...tenantFields,
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
    invoiceNo: String,
    printNo: { type: Number, required: true }, // কততম প্রিন্ট (১ = প্রথম)
    isReprint: { type: Boolean, default: false },
    copies: { type: [String], default: [] },
    paper: String,
    templateVersion: Number,
    userId: String,
    userName: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

PrintLogSchema.index({ clinicId: 1, invoiceId: 1, createdAt: -1 });

export default mongoose.models.PrintLog || mongoose.model("PrintLog", PrintLogSchema);
