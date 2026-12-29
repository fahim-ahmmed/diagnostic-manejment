import mongoose from "mongoose";
import { DEFAULT_PLATFORM_SETTINGS } from "../config/plans.config.js";

const PlatformSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    bkashNumber: { type: String, trim: true, default: DEFAULT_PLATFORM_SETTINGS.bkashNumber },
    nagadNumber: { type: String, trim: true, default: DEFAULT_PLATFORM_SETTINGS.nagadNumber },
    supportPhone: { type: String, trim: true, default: DEFAULT_PLATFORM_SETTINGS.supportPhone },
    supportWhatsapp: { type: String, trim: true, default: DEFAULT_PLATFORM_SETTINGS.supportWhatsapp },
    supportEmail: { type: String, trim: true, default: DEFAULT_PLATFORM_SETTINGS.supportEmail },
    paymentNote: { type: String, trim: true, default: DEFAULT_PLATFORM_SETTINGS.paymentNote },
    announcement: { type: String, trim: true, default: "" },
    mainDomain: { type: String, trim: true, lowercase: true, default: "" },
    serverIp: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

const PlatformSetting =
  mongoose.models.PlatformSetting || mongoose.model("PlatformSetting", PlatformSettingSchema);

export async function getPlatformSettings() {
  const envRoot = process.env.ROOT_DOMAIN && !process.env.ROOT_DOMAIN.includes("localhost")
    ? process.env.ROOT_DOMAIN
    : "";
  try {
    const doc = await PlatformSetting.findOne({ key: "global" }).lean();
    if (!doc) {
      return {
        ...DEFAULT_PLATFORM_SETTINGS,
        mainDomain: envRoot,
        serverIp: process.env.SERVER_IP || "",
      };
    }
    return {
      bkashNumber: doc.bkashNumber || DEFAULT_PLATFORM_SETTINGS.bkashNumber,
      nagadNumber: doc.nagadNumber || DEFAULT_PLATFORM_SETTINGS.nagadNumber,
      supportPhone: doc.supportPhone || DEFAULT_PLATFORM_SETTINGS.supportPhone,
      supportWhatsapp: doc.supportWhatsapp || DEFAULT_PLATFORM_SETTINGS.supportWhatsapp,
      supportEmail: doc.supportEmail || DEFAULT_PLATFORM_SETTINGS.supportEmail,
      paymentNote: doc.paymentNote || DEFAULT_PLATFORM_SETTINGS.paymentNote,
      announcement: doc.announcement || "",
      mainDomain: doc.mainDomain || envRoot,
      serverIp: doc.serverIp || "",
    };
  } catch {
    return {
      ...DEFAULT_PLATFORM_SETTINGS,
      mainDomain: envRoot,
      serverIp: "",
    };
  }
}

export default PlatformSetting;
