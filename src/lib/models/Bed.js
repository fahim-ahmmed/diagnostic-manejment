import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const BedSchema = new Schema(
  {
    ...tenantFields,
    wardId: { type: Schema.Types.ObjectId, ref: "Ward", required: true },
    wardName: { type: String, default: "" },
    number: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["general", "cabin", "ac_cabin", "icu", "nicu", "other"],
      default: "general",
    },
    dailyCharge: { type: Number, required: true, min: 0 }, // integer paisa
    status: {
      type: String,
      enum: ["available", "occupied", "cleaning"],
      default: "available",
    },
    currentAdmissionId: { type: Schema.Types.ObjectId, ref: "Admission", default: null },
    active: { type: Boolean, default: true },
    notes: { type: String, default: "" },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true }
);

BedSchema.index({ clinicId: 1, wardId: 1, number: 1 }, { unique: true });
BedSchema.index({ clinicId: 1, status: 1, active: 1 });
BedSchema.index({ clinicId: 1, currentAdmissionId: 1 });

export default mongoose.models.Bed || mongoose.model("Bed", BedSchema);
