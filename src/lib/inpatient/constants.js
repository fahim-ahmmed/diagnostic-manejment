// ইনপেশেন্ট, ডেলিভারি ও OT-র স্থির মান ও বাংলা লেবেল (Pure)

export const WARD_TYPES = ["general", "cabin", "icu", "nicu", "post_op", "maternity", "other"];
export const WARD_TYPE_LABELS = {
  general: "জেনারেল ওয়ার্ড",
  cabin: "কেবিন",
  icu: "আইসিইউ (ICU)",
  nicu: "এনআইসিইউ (NICU)",
  post_op: "পোস্ট-অপারেটিভ",
  maternity: "প্রসূতি ওয়ার্ড",
  other: "অন্যান্য",
};

export const BED_TYPES = ["general", "cabin", "ac_cabin", "icu", "nicu", "other"];
export const BED_TYPE_LABELS = {
  general: "জেনারেল বেড",
  cabin: "নন-এসি কেবিন",
  ac_cabin: "এসি কেবিন",
  icu: "আইসিইউ বেড",
  nicu: "এনআইসিইউ বেড",
  other: "অন্যান্য",
};

export const BED_STATUSES = ["available", "occupied", "cleaning"];
export const BED_STATUS_LABELS = {
  available: "খালি",
  occupied: "ভর্তি আছে",
  cleaning: "পরিষ্কার চলছে",
};

export const ADMISSION_STATUSES = ["admitted", "discharged", "referred", "expired", "lama"];
export const DISCHARGE_STATUSES = ["discharged", "referred", "expired", "lama"];
export const ADMISSION_STATUS_LABELS = {
  admitted: "ভর্তি আছে",
  discharged: "ডিসচার্জড",
  referred: "রেফার্ড",
  expired: "মৃত (Expired)",
  lama: "নিজ দায়িত্বে চলে গেছেন (LAMA)",
};

export const CHARGE_TYPES = ["bed", "doctor_visit", "nursing", "medicine", "service", "test", "delivery_package", "ot"];
export const CHARGE_TYPE_LABELS = {
  bed: "বেড ভাড়া",
  doctor_visit: "ডাক্তার ভিজিট",
  nursing: "নার্সিং চার্জ",
  medicine: "ওষুধ",
  service: "সার্ভিস/প্রসিডিউর",
  test: "প্যাথলজি/টেস্ট",
  delivery_package: "ডেলিভারি প্যাকেজ",
  ot: "অপারেশন থিয়েটার (OT)",
};

export const PAYMENT_METHODS = ["cash", "bkash", "nagad", "card", "bank"];
export const PAYMENT_METHOD_LABELS = {
  cash: "নগদ",
  bkash: "বিকাশ",
  nagad: "নগদ (MFS)",
  card: "কার্ড",
  bank: "ব্যাংক",
};

export const DELIVERY_TYPES = ["normal", "c_section"];
export const DELIVERY_TYPE_LABELS = {
  normal: "নরমাল ডেলিভারি",
  c_section: "সিজারিয়ান (C-section)",
};

export const BABY_OUTCOMES = ["live", "stillbirth"];
export const BABY_OUTCOME_LABELS = {
  live: "জীবিত জন্ম",
  stillbirth: "মৃত জন্ম",
};

export const OT_STATUSES = ["scheduled", "in_progress", "completed", "cancelled"];
export const OT_STATUS_LABELS = {
  scheduled: "নির্ধারিত",
  in_progress: "চলমান",
  completed: "সম্পন্ন",
  cancelled: "বাতিল",
};

export const BED_BILLING_MODES = ["calendar_night", "per_24h"];
export const BED_BILLING_MODE_LABELS = {
  calendar_night: "ক্যালেন্ডার রাত (Asia/Dhaka মধ্যরাত)",
  per_24h: "প্রতি ২৪ ঘণ্টা ব্লক",
};

export const STATUTORY_BIRTH_NOTICE =
  "বিঃদ্রঃ সরকারি জন্ম ও মৃত্যু নিবন্ধন এবং সরকারি রিপোর্টিংয়ের নিয়ম ক্লিনিককে নিজের দায়িত্বে মানতে হবে; সিস্টেম শুধু ক্লিনিক্যাল রেকর্ড ধরে রাখে।";
