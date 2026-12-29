import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const TestSchema = new mongoose.Schema(
  {
    ...tenantFields,
    code: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: "অন্যান্য" },
    price: { type: Number, default: 0, min: 0 }, // পয়সায়
    sampleType: { type: String, trim: true, default: "" },
    preparation: { type: String, trim: true, default: "" },
    reportTime: { type: String, trim: true, default: "" },
    active: { type: Boolean, default: true },
    masterId: { type: mongoose.Schema.Types.ObjectId, ref: "MasterTest" },
  },
  { timestamps: true }
);

TestSchema.index({ clinicId: 1, code: 1 }, { unique: true });
TestSchema.index({ clinicId: 1, category: 1, name: 1 });

export default mongoose.models.Test || mongoose.model("Test", TestSchema);
