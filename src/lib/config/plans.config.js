import { MODULE_KEYS, normalizeModules } from "./modules.config.js";

const BASIC = ["opd", "tests", "billing"];
const STANDARD = [...BASIC, "lab", "accounts", "referral", "sms"];
const PREMIUM = [...STANDARD, "inpatient", "delivery", "ot", "analytics"];

export const TRIAL_DAYS = 7;

export const BILL_TOPUP_PACKS = [
  { id: "pack_100", bills: 100, priceBdt: 200, label: "+১০০টি অতিরিক্ত বিল", sub: "৳২ / বিল" },
  { id: "pack_250", bills: 250, priceBdt: 500, label: "+২৫০টি অতিরিক্ত বিল", sub: "৳২ / বিল" },
  { id: "pack_500", bills: 500, priceBdt: 900, label: "+৫০০টি অতিরিক্ত বিল", sub: "৳১.৮০ / বিল (সেভ)" },
];

export const PLANS = {
  basic: {
    key: "basic",
    label: "স্টার্টার (Starter)",
    shortLabel: "স্টার্টার",
    priceBdt: 990,
    priceLabel: "৳৯৯০/মাস",
    badge: "শুরুর জন্য",
    billLimitLabel: "৪০০টি বিল / মাস",
    description: "নতুন ও ছোট ডায়াগনস্টিক সেন্টারের জন্য POS ক্যাশ বিলিং, টেস্ট তালিকা ও ডাক্তার সিরিয়াল।",
    modules: BASIC,
    customDomain: false,
    limits: { maxStaff: 5, smsCredits: 0, monthlyBills: 400 },
    features: [
      "প্রতি মাসে ৪০০টি বিল (শেষ হলে টপ-আপ সুবিধা)",
      "ওয়াক-ইন POS ক্যাশ বিলিং ও রিসিট প্রিন্ট",
      "১৮১+ মাস্টার টেস্ট ক্যাটালগ ও CSV ইমপোর্ট",
      "ডাক্তার তালিকা ও সিরিয়াল বুকিং (OPD)",
      "সর্বোচ্চ ৫ জন স্টাফ (আলাদা লগইন লিংক)",
    ],
    excluded: [
      "ডিউ কালেকশন সেন্টার (প্রোফেশনাল থেকে)",
      "ল্যাব ওয়ার্কলিস্ট ও রিপোর্ট প্রিন্ট",
      "নিজস্ব পাবলিক ওয়েবসাইট ও কেবিন ভর্তি",
    ],
  },
  standard: {
    key: "standard",
    label: "প্রোফেশনাল (Pro)",
    shortLabel: "প্রোফেশনাল",
    priceBdt: 1490,
    priceLabel: "৳১,৪৯০/মাস",
    badge: "সবচেয়ে জনপ্রিয়",
    billLimitLabel: "৯০০টি বিল / মাস",
    description: "পূর্ণাঙ্গ ডায়াগনস্টিক সেন্টারের জন্য ডিউ কালেকশন, ল্যাব রিপোর্ট, হিসাব ও রেফারেল কমিশন।",
    modules: STANDARD,
    customDomain: false,
    limits: { maxStaff: 15, smsCredits: 200, monthlyBills: 900 },
    features: [
      "প্রতি মাসে ৯০০টি বিল (স্টার্টারের সব সুবিধা)",
      "ডিউ কালেকশন সেন্টার (আংশিক পেমেন্ট ও বকেয়া ট্র্যাকিং)",
      "পূর্ণাঙ্গ ল্যাব ওয়ার্কলিস্ট, বারকোড ও রিপোর্ট প্রিন্ট",
      "হিসাব, দৈনিক খরচ, ক্যাশ ক্লোজিং ও লাভ-ক্ষতি",
      "ডাক্তার ও রেফারেল কমিশন অটো হিসাব",
      "হেলথ চেকআপ প্যাকেজ ও কাস্টম প্রিন্ট প্যাড",
      "সর্বোচ্চ ১৫ জন স্টাফ + ২০০ SMS/মাস",
    ],
    excluded: [
      "নিজস্ব পাবলিক ওয়েবসাইট ও কাস্টম ডোমেইন",
      "কেবিন, ওয়ার্ড বেড (ভর্তি) ও অডিট লগ",
    ],
  },
  premium: {
    key: "premium",
    label: "প্রিমিয়াম (Premium)",
    shortLabel: "প্রিমিয়াম",
    priceBdt: 1990,
    priceLabel: "৳১,৯৯০/মাস",
    badge: "আনলিমিটেড",
    billLimitLabel: "আনলিমিটেড বিল",
    description: "বড় ডায়াগনস্টিক ও ক্লিনিকের জন্য আনলিমিটেড বিলিং, নিজস্ব ওয়েবসাইট, কেবিন ভর্তি ও সিকিউরিটি।",
    modules: PREMIUM,
    customDomain: true,
    limits: { maxStaff: 50, smsCredits: 1000, monthlyBills: 0 },
    features: [
      "আনলিমিটেড মাসিক বিল (কোনো লিমিট নেই)",
      "প্রোফেশনালের সব সুবিধা + মাল্টি-কাউন্টার",
      "নিজস্ব পাবলিক ক্লিনিক ওয়েবসাইট + নো-কোড কাস্টমাইজার",
      "রুম, কেবিন, ওয়ার্ড বেড (ভর্তি), OT ও ডেলিভারি",
      "স্টাফ সিকিউরিটি অডিট লগ ও এক্সিকিউটিভ চার্ট",
      "সর্বোচ্চ ৫০+ স্টাফ + ১,০০০ SMS/মাস + প্রায়োরিটি সাপোর্ট",
    ],
    excluded: [],
  },
};

export const PLAN_KEYS = Object.keys(PLANS);

export function modulesForPlan(planKey) {
  const def = PLANS[planKey] || PLANS.basic;
  const obj = {};
  for (const k of MODULE_KEYS) obj[k] = def.modules.includes(k);
  return normalizeModules(obj);
}

export function limitsForPlan(planKey) {
  const def = PLANS[planKey] || PLANS.basic;
  return { ...def.limits };
}

export function getDhakaMonthKey(date = new Date()) {
  const dhaka = new Date(date.getTime() + 6 * 60 * 60 * 1000);
  return dhaka.toISOString().slice(0, 7);
}

export function getClinicBillQuota(clinic, monthKey = getDhakaMonthKey()) {
  const planDef = PLANS[clinic?.plan] || PLANS.basic;
  const overrides = clinic?.moduleSettings?.overrides || {};
  const customLimit = overrides.customMonthlyBillLimit;
  const baseLimit =
    customLimit !== undefined && customLimit !== null && customLimit !== ""
      ? Number(customLimit)
      : Number(planDef.limits?.monthlyBills ?? 400);

  const extraMonth = clinic?.moduleSettings?.extraBillsMonth || "";
  const extraBills = extraMonth === monthKey ? Number(clinic?.moduleSettings?.extraBillsCount || 0) : 0;

  if (!baseLimit || baseLimit <= 0) {
    return { unlimited: true, baseLimit: 0, extraBills: 0, totalAllowed: 0 };
  }
  return {
    unlimited: false,
    baseLimit,
    extraBills,
    totalAllowed: baseLimit + extraBills,
  };
}

export const SELECTABLE_PLAN_KEYS = ["basic", "standard", "premium"];

export const DEFAULT_PLATFORM_SETTINGS = {
  bkashNumber: "01700000000",
  nagadNumber: "01700000000",
  supportPhone: "01700000000",
  supportWhatsapp: "8801700000000",
  supportEmail: "support@clinic.local",
  paymentNote: "বিকাশ বা নগদে Send Money করে আপনার TrxID ও প্রেরক নম্বর নিচে জমা দিন।",
};
