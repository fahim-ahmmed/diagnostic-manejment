import mongoose from "mongoose";
import { tenantFields } from "../db/tenant-fields.js";

const ExpenseSchema = new mongoose.Schema(
  {
    ...tenantFields,
    category: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 1 }, // পয়সা
    method: { type: String, enum: ["cash", "bkash", "nagad", "card", "bank"], default: "cash" },
    date: { type: String, required: true }, // ঢাকা YYYY-MM-DD
    note: { type: String, trim: true, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true }
);

ExpenseSchema.index({ clinicId: 1, date: -1 });
ExpenseSchema.index({ clinicId: 1, category: 1, date: -1 });

export default mongoose.models.Expense || mongoose.model("Expense", ExpenseSchema);
