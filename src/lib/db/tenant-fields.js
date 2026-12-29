import mongoose from "mongoose";

// ক্লিনিক-ডেটার প্রতিটা মডেলে এটা spread করুন:
//   new Schema({ ...tenantFields, name: String }, { timestamps: true })
// এবং কম্পাউন্ড ইনডেক্সে clinicId সবসময় প্রথমে রাখুন: schema.index({ clinicId: 1, ... })
export const tenantFields = {
  clinicId: { type: mongoose.Schema.Types.ObjectId, ref: "Clinic", required: true, index: true },
  createdBy: { type: String },
};
