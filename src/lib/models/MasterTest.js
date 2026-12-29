import mongoose from "mongoose";

// সুপার-অ্যাডমিনের মাস্টার টেস্ট টেমপ্লেট (ক্লিনিক-নির্দিষ্ট নয়, তাই clinicId নেই)
const MasterTestSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: "অন্যান্য" },
    suggestedPrice: { type: Number, default: 0, min: 0 }, // পয়সায়
    sampleType: { type: String, trim: true, default: "" },
    preparation: { type: String, trim: true, default: "" },
    reportTime: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

MasterTestSchema.index({ category: 1, name: 1 });

export default mongoose.models.MasterTest || mongoose.model("MasterTest", MasterTestSchema);
