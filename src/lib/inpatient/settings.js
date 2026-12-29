// ইনপেশেন্ট মডিউল সেটিংসের ডিফল্ট ও নরমালাইজার (Pure)
import { BED_BILLING_MODES, STATUTORY_BIRTH_NOTICE } from "./constants.js";

export const DEFAULT_INPATIENT_SETTINGS = {
  bedBillingMode: "calendar_night",
  per24hGraceMinutes: 0,
  requireDiscountDoctor: true,
  deliveryPackages: [
    { id: "normal", name: "নরমাল ডেলিভারি প্যাকেজ", type: "normal", price: 1500000 },
    { id: "c_section", name: "সিজারিয়ান ডেলিভারি প্যাকেজ", type: "c_section", price: 3500000 },
  ],
  birthFormHeader: "জন্ম তথ্য ফর্ম (ক্লিনিক রেকর্ড)",
  birthFormFooter: STATUTORY_BIRTH_NOTICE,
};

export function normalizeInpatientSettings(raw = {}) {
  const mode = BED_BILLING_MODES.includes(raw?.bedBillingMode)
    ? raw.bedBillingMode
    : DEFAULT_INPATIENT_SETTINGS.bedBillingMode;
  const grace = Math.max(0, Math.min(720, Math.trunc(Number(raw?.per24hGraceMinutes) || 0)));
  const requireDiscountDoctor = raw?.requireDiscountDoctor !== false;

  let packages = DEFAULT_INPATIENT_SETTINGS.deliveryPackages;
  if (Array.isArray(raw?.deliveryPackages) && raw.deliveryPackages.length > 0) {
    packages = raw.deliveryPackages
      .filter((p) => p && typeof p.name === "string" && p.name.trim())
      .map((p, i) => ({
        id: String(p.id || `pkg-${i + 1}`),
        name: p.name.trim(),
        type: p.type === "c_section" ? "c_section" : "normal",
        price: Math.max(0, Math.trunc(Number(p.price) || 0)),
      }));
  }

  return {
    bedBillingMode: mode,
    per24hGraceMinutes: grace,
    requireDiscountDoctor,
    deliveryPackages: packages,
    birthFormHeader:
      typeof raw?.birthFormHeader === "string" && raw.birthFormHeader.trim()
        ? raw.birthFormHeader.trim()
        : DEFAULT_INPATIENT_SETTINGS.birthFormHeader,
    birthFormFooter:
      typeof raw?.birthFormFooter === "string" && raw.birthFormFooter.trim()
        ? raw.birthFormFooter.trim()
        : DEFAULT_INPATIENT_SETTINGS.birthFormFooter,
  };
}
