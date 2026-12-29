// DocTemplate type "discharge" এর ডিফল্ট কনফিগ নিবন্ধন (Pure)
import { registerTemplateDefault } from "../templates/registry.js";

export const DEFAULT_DISCHARGE_TEMPLATE = {
  title: "ডিসচার্জ সামারি ও চূড়ান্ত বিল",
  paper: "A4",
  showLogo: true,
  showProvisionalDiagnosis: true,
  showFinalDiagnosis: true,
  showTreatmentGiven: true,
  showConditionAtDischarge: true,
  showAdvice: true,
  showFollowUp: true,
  showBedBreakdown: true,
  showManualCharges: true,
  showAdvances: true,
  headerNote: "",
  footerNote: "জরুরি প্রয়োজনে ক্লিনিকের জরুরি বিভাগে যোগাযোগ করুন।",
  doctorSignatureLabel: "দায়িত্বপ্রাপ্ত ডাক্তার",
  receiverSignatureLabel: "রোগী / অভিভাবকের স্বাক্ষর",
};

registerTemplateDefault("discharge", DEFAULT_DISCHARGE_TEMPLATE);

export function normalizeDischargeTemplate(raw = {}) {
  return {
    ...DEFAULT_DISCHARGE_TEMPLATE,
    ...(raw && typeof raw === "object" ? raw : {}),
    paper: raw?.paper === "A5" ? "A5" : "A4",
  };
}
