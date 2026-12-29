import mongoose from "mongoose";
import { MODULE_KEYS } from "../config/modules.config.js";
import { PLAN_KEYS } from "../config/plans.config.js";

const modulesShape = Object.fromEntries(
  MODULE_KEYS.map((k) => [k, { type: Boolean, default: false }])
);

const ClinicSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    customDomain: { type: String, lowercase: true, trim: true },
    status: { type: String, enum: ["trial", "active", "suspended"], default: "trial" },
    plan: { type: String, enum: PLAN_KEYS, default: "basic" },
    modules: { type: new mongoose.Schema(modulesShape, { _id: false }), default: () => ({}) },
    limits: {
      maxStaff: { type: Number, default: 5 },
      smsCredits: { type: Number, default: 0 },
    },
    contact: {
      phone: String,
      email: String,
      address: String,
    },
    theme: {
      logo: String,
      padImage: String,
      invoicePadImage: String,
      invoicePadTopMm: { type: Number, default: 42 },
      invoicePadBottomMm: { type: Number, default: 22 },
      reportPadImage: String,
      reportPadTopMm: { type: Number, default: 45 },
      reportPadBottomMm: { type: Number, default: 25 },
      printStyle: { type: String, enum: ["classic", "modern", "custom_pad"], default: "classic" },
      primaryColor: { type: String, default: "#0f766e" },
      headerText: String,
      footerText: String,
      // Popular-style receipt customizable fields
      billTitle: { type: String, default: "BILLCASH Bill" },
      counterName: { type: String, default: "OPD COUNTER" },
      signatoryLabel: { type: String, default: "Authorised Signatory" },
      workingHour: { type: String, default: "Working Hour: 7:00 am to 11:00 pm" },
      noteBn: {
        type: String,
        default: "বি.দ্রঃ পরীক্ষা করার আগে রোগীর নাম, বয়স, ডাক্তারের নাম, পুরুষ/মহিলা ইত্যাদি তথ্য সঠিক আছে কিনা দেখে নিন।",
      },
      noteEn: {
        type: String,
        default: "N.B.: Please check all the information printed here is correct.",
      },
      onlineReportInfo: { type: String, default: "" },
    },
    settings: {
      currency: { type: String, default: "BDT" },
      invoicePrefix: { type: String, default: "INV" },
      taxPercent: { type: Number, default: 0 },
      printSize: { type: String, default: "A4" },
      patientPrefix: { type: String, default: "P" },
    },
    moduleSettings: { type: mongoose.Schema.Types.Mixed, default: {} },
    subscription: {
      startsAt: { type: Date, default: () => new Date() },
      expiresAt: { type: Date },
      graceDays: { type: Number, default: 7 },
    },
    createdBy: String,
  },
  { timestamps: true }
);

ClinicSchema.index(
  { customDomain: 1 },
  { unique: true, partialFilterExpression: { customDomain: { $type: "string" } } }
);

export default mongoose.models.Clinic || mongoose.model("Clinic", ClinicSchema);
