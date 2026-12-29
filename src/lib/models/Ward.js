import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const WardSchema = new Schema(
  {
    ...tenantFields,
    name: { type: String, required: true, trim: true },
    floor: { type: String, default: "", trim: true },
    type: {
      type: String,
      enum: ["general", "cabin", "icu", "nicu", "post_op", "maternity", "other"],
      default: "general",
    },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    notes: { type: String, default: "" },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true }
);

WardSchema.index({ clinicId: 1, name: 1 }, { unique: true });
WardSchema.index({ clinicId: 1, active: 1, sortOrder: 1 });

export default mongoose.models.Ward || mongoose.model("Ward", WardSchema);
