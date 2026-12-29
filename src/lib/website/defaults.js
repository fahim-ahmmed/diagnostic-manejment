// প্রিমিয়াম পাবলিক ক্লিনিক ওয়েবসাইট — থিম প্রিসেট, ডিফল্ট সেকশন ও মার্জার (Pure)

export const WEBSITE_THEMES = {
  teal_hospital: {
    id: "teal_hospital",
    name: "টিল হসপিটাল",
    desc: "আধুনিক ডায়াগনস্টিক ও ক্লিনিক্যাল লুক",
    primaryColor: "#0f766e",
    secondaryColor: "#0d9488",
    accentColor: "#f59e0b",
    heroBg: "#f0fdfa",
  },
  royal_care: {
    id: "royal_care",
    name: "রয়্যাল ব্লু কেয়ার",
    desc: "কর্পোরেট ও স্পেশালাইজড হাসপাতাল স্টাইল",
    primaryColor: "#1d4ed8",
    secondaryColor: "#0284c7",
    accentColor: "#f59e0b",
    heroBg: "#eff6ff",
  },
  emerald_clinic: {
    id: "emerald_clinic",
    name: "এমারেল্ড ক্লিনিক",
    desc: "সতেজ, পরিচ্ছন্ন ও ভরসাযোগ্য মেডিকেল লুক",
    primaryColor: "#047857",
    secondaryColor: "#059669",
    accentColor: "#d97706",
    heroBg: "#ecfdf5",
  },
};

export const SECTION_META = {
  hero: { id: "hero", label: "হিরো ব্যানার ও শিরোনাম", icon: "🏥" },
  highlights: { id: "highlights", label: "২৪/৭ ও হোম স্যাম্পল ব্যাজ", icon: "✨" },
  doctors: { id: "doctors", label: "বিশেষজ্ঞ ডাক্তার ও সময়সূচি", icon: "🩺" },
  tests: { id: "tests", label: "টেস্ট ও মূল্য তালিকা", icon: "🧪" },
  packages: { id: "packages", label: "হেলথ চেকআপ প্যাকেজ", icon: "🎁" },
  customBlocks: { id: "customBlocks", label: "কাস্টম অফার / নোটিশ ব্লক", icon: "📢" },
  about: { id: "about", label: "আমাদের সম্পর্কে", icon: "ℹ️" },
  contact: { id: "contact", label: "ঠিকানা, হটলাইন ও গুগল ম্যাপ", icon: "📍" },
};

export const DEFAULT_SECTIONS = [
  { id: "hero", enabled: true },
  { id: "highlights", enabled: true },
  { id: "doctors", enabled: true },
  { id: "tests", enabled: true },
  { id: "packages", enabled: true },
  { id: "customBlocks", enabled: true },
  { id: "about", enabled: true },
  { id: "contact", enabled: true },
];

export const DAY_NAMES_BN = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];

export function mergeWebsiteConfig(clinic) {
  const saved = clinic?.moduleSettings?.publicWebsite || {};
  const themeKey = WEBSITE_THEMES[saved.themePreset] ? saved.themePreset : "teal_hospital";
  const themeDef = WEBSITE_THEMES[themeKey];

  // সেকশন অর্ডার নিরাপদভাবে মার্জ করি (নতুন কোনো সেকশন থাকলে শেষে যুক্ত হবে)
  const savedSections = Array.isArray(saved.sections) ? saved.sections : [];
  const seen = new Set();
  const sections = [];
  for (const s of savedSections) {
    if (s && SECTION_META[s.id] && !seen.has(s.id)) {
      seen.add(s.id);
      sections.push({ id: s.id, enabled: s.enabled !== false });
    }
  }
  for (const d of DEFAULT_SECTIONS) {
    if (!seen.has(d.id)) {
      seen.add(d.id);
      sections.push({ id: d.id, enabled: d.enabled });
    }
  }

  return {
    enabled: saved.enabled === true,
    themePreset: themeKey,
    primaryColor: saved.primaryColor || clinic?.theme?.primaryColor || themeDef.primaryColor,
    secondaryColor: saved.secondaryColor || themeDef.secondaryColor,
    accentColor: saved.accentColor || themeDef.accentColor,
    heroBg: saved.heroBg || themeDef.heroBg,
    heroBadge: saved.heroBadge ?? "আধুনিক ডিজিটাল ডায়াগনস্টিক ও কনসালটেশন সেন্টার",
    heroTitle: saved.heroTitle ?? `${clinic?.name || "আমাদের ক্লিনিক"} — নির্ভুল পরীক্ষা, নির্ভরযোগ্য সেবা`,
    heroSubtitle:
      saved.heroSubtitle ??
      "অভিজ্ঞ বিশেষজ্ঞ ডাক্তার, অত্যাধুনিক ল্যাব মেশিন এবং দ্রুত ডিজিটাল রিপোর্ট ডেলিভারি। এখন ঘরে বসেই ডাক্তারদের সময়সূচি ও টেস্ট তালিকা দেখুন।",
    heroImageUrl: saved.heroImageUrl || "",
    hotline: saved.hotline ?? clinic?.contact?.phone ?? "",
    whatsapp: saved.whatsapp ?? clinic?.contact?.phone ?? "",
    email: saved.email ?? clinic?.contact?.email ?? "",
    address: saved.address ?? clinic?.contact?.address ?? "",
    openingHours: saved.openingHours ?? "প্রতিদিন সকাল ৮:০০টা – রাত ১০:০০টা (জরুরি সেবা ২৪ ঘণ্টা)",
    aboutText:
      saved.aboutText ??
      `${clinic?.name || "আমাদের সেন্টার"} আধুনিক প্যাথলজি, ইমেজিং এবং বিশেষজ্ঞ ডাক্তারদের চেম্বার সেবা নিয়ে রোগীদের পাশে রয়েছে। প্রতিটি রিপোর্ট অভিজ্ঞ প্যাথলজিস্ট দ্বারা যাচাইকৃত।`,
    facebookUrl: saved.facebookUrl || "",
    googleMapEmbedUrl: saved.googleMapEmbedUrl || "",
    showTestPrices: saved.showTestPrices !== false,
    showDoctorFees: saved.showDoctorFees !== false,
    showOnlineBooking: saved.showOnlineBooking !== false,
    highlights: Array.isArray(saved.highlights) && saved.highlights.length > 0
      ? saved.highlights
      : [
          { icon: "🔬", title: "নির্ভুল ডিজিটাল ল্যাব", desc: "আধুনিক অটোমেটেড মেশিনে পরীক্ষা" },
          { icon: "🩺", title: "বিশেষজ্ঞ ডাক্তার", desc: "অভিজ্ঞ কনসালটেন্টদের নিয়মিত চেম্বার" },
          { icon: "🏠", title: "হোম স্যাম্পল কালেকশন", desc: "ফোন করলেই বাসা থেকে স্যাম্পল সংগ্রহ" },
          { icon: "⚡", title: "দ্রুত রিপোর্ট ডেলিভারি", desc: "নির্ধারিত সময়ে নির্ভুল রিপোর্ট" },
        ],
    customBlocks: Array.isArray(saved.customBlocks) ? saved.customBlocks : [],
    sections,
  };
}
