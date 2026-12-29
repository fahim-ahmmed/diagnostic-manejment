import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const { Schema } = mongoose;

const ReconciliationSchema = new Schema(
  {
    ...tenantFields,
    date: { type: String, required: true }, // যে দিনের চেক (ঢাকা YYYY-MM-DD)
    checks: { type: [Schema.Types.Mixed], default: [] }, // [{name, label, ok, expected, actual, diff, count, details[]}]
    status: { type: String, enum: ["ok", "mismatch", "resolved"], default: "ok" },
    signature: { type: String, default: "" },
    reason: { type: String, default: "" }, // অমিলে আবশ্যক কারণ
    reasonBy: { type: String, default: "" },
    reasonAt: { type: Date },
    ranAt: { type: Date },
    ranByName: { type: String, default: "" },
    source: { type: String, enum: ["manual", "cron"], default: "manual" },
  },
  { timestamps: true }
);

// দিন প্রতি একটা রেকর্ড; আবার চালালে হালনাগাদ হয়
ReconciliationSchema.index({ clinicId: 1, date: 1 }, { unique: true });
ReconciliationSchema.index({ clinicId: 1, status: 1, date: -1 });

export default mongoose.models.Reconciliation || mongoose.model("Reconciliation", ReconciliationSchema);
