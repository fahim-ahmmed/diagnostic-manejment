import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const RangeSchema = new mongoose.Schema(
  {
    gender: { type: String, enum: ["any", "male", "female"], default: "any" },
    minAgeYears: Number,
    maxAgeYears: Number,
    low: Number,
    high: Number,
    text: String,
  },
  { _id: false }
);

const ParamSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true },
    unit: { type: String, default: "" },
    type: { type: String, enum: ["number", "text", "select"], default: "number" },
    options: [String],
    optional: { type: Boolean, default: false },
    refRanges: [RangeSchema],
    criticalLow: Number,
    criticalHigh: Number,
    plausibleMin: Number,
    plausibleMax: Number,
  },
  { _id: false }
);

const TestTemplateSchema = new mongoose.Schema(
  {
    ...tenantFields,
    testId: { type: mongoose.Schema.Types.ObjectId, ref: "Test", required: true },
    parameters: [ParamSchema],
    note: { type: String, default: "" },
  },
  { timestamps: true }
);

TestTemplateSchema.index({ clinicId: 1, testId: 1 }, { unique: true });

export default mongoose.models.TestTemplate || mongoose.model("TestTemplate", TestTemplateSchema);
