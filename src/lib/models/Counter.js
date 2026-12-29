import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

// ক্লিনিক অনুযায়ী ক্রমিক সংখ্যা (রোগী নম্বর, সিরিয়াল, পরে ইনভয়েস নম্বর)
const CounterSchema = new mongoose.Schema(
  { ...tenantFields, key: { type: String, required: true }, seq: { type: Number, default: 0 } },
  { timestamps: true }
);

CounterSchema.index({ clinicId: 1, key: 1 }, { unique: true });

export default mongoose.models.Counter || mongoose.model("Counter", CounterSchema);
