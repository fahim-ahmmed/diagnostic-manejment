import mongoose from "mongoose";

const ClinicNoticeSchema = new mongoose.Schema(
  {
    targetType: { type: String, enum: ["all", "clinic"], default: "all" },
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: "Clinic", default: null },
    clinicName: { type: String, trim: true, default: "" },
    title: { type: String, trim: true, default: "জরুরি নোটিশ" },
    message: { type: String, trim: true, required: true },
    severity: { type: String, enum: ["info", "warning", "urgent"], default: "warning" },
    active: { type: Boolean, default: true },
    createdBy: { type: String, default: "Super Admin" },
  },
  { timestamps: true }
);

ClinicNoticeSchema.index({ active: 1, targetType: 1, clinicId: 1, createdAt: -1 });

export default mongoose.models.ClinicNotice || mongoose.model("ClinicNotice", ClinicNoticeSchema);
