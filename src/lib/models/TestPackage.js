import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const TestPackageSchema = new mongoose.Schema(
  {
    ...tenantFields,
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    testIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Test" }],
    price: { type: Number, default: 0, min: 0 }, // পয়সায়
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

TestPackageSchema.index({ clinicId: 1, active: 1, name: 1 });

export default mongoose.models.TestPackage || mongoose.model("TestPackage", TestPackageSchema);
