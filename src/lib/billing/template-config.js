// ইনভয়েস টেমপ্লেটের কনফিগ (Pure): ডিফল্ট, প্রিসেট, যাচাই/পরিষ্কার, কাগজের মাপ।
// DocTemplate (type "invoice") এর config এই আকারেই সংরক্ষিত হয়।

export const PAPER_SIZES = ["A4", "A5", "thermal80", "thermal58"];
export const PAPER_LABELS = { A4: "A4", A5: "A5", thermal80: "থার্মাল ৮০ মিমি", thermal58: "থার্মাল ৫৮ মিমি" };
export const TABLE_STYLES = ["grid", "lines", "striped", "plain"];
export const TABLE_STYLE_LABELS = { grid: "ঘরসহ (গ্রিড)", lines: "শুধু লাইন", striped: "একান্তর রঙ", plain: "সাদামাটা" };
export const PRESET_KEYS = ["classic", "compact", "modern", "thermal"];
export const PRESET_LABELS = { classic: "ক্লাসিক", compact: "কমপ্যাক্ট", modern: "মডার্ন", thermal: "থার্মাল" };
export const LOGO_MODES = ["theme", "custom", "none"];

export const SHOW_KEYS = [
  "patientAge", "patientGender", "patientPhone", "doctor", "referrer", "discountPercent", "discountDoctor",
  "due", "paymentMethod", "qr", "barcode", "cashier", "signature",
];

export const SHOW_LABELS = {
  patientAge: "রোগীর বয়স",
  patientGender: "রোগীর লিঙ্গ",
  patientPhone: "রোগীর মোবাইল",
  doctor: "ডাক্তার (ভিজিট থাকলে)",
  referrer: "রেফারার (শুধু অফিস কপি)",
  discountPercent: "ডিসকাউন্ট %",
  discountDoctor: "ডিসকাউন্ট দেওয়া ডাক্তার (শুধু অফিস কপি)",
  due: "বাকি",
  paymentMethod: "পেমেন্টের মাধ্যম",
  qr: "QR কোড",
  barcode: "বারকোড",
  cashier: "ক্যাশিয়ারের নাম (শুধু অফিস কপি)",
  signature: "স্বাক্ষরের লাইন",
};

// ইংরেজি/অন্য নামে বদলানো যায় এমন লেবেল (যেমন title: ইনভয়েস → মানি রিসিট)
export const LABEL_DEFAULTS = {
  title: "ইনভয়েস",
  invoiceNo: "ইনভয়েস নং",
  date: "তারিখ",
  patient: "রোগী",
  patientNo: "রোগী নং",
  age: "বয়স",
  gender: "লিঙ্গ",
  phone: "মোবাইল",
  doctor: "ডাক্তার",
  referrer: "রেফারার",
  discountDoctor: "ডিসকাউন্ট দিয়েছেন",
  item: "বিবরণ",
  qty: "সংখ্যা",
  unitPrice: "দর",
  amount: "টাকা",
  subtotal: "সাবটোটাল",
  discount: "ডিসকাউন্ট",
  tax: "ভ্যাট",
  total: "মোট",
  paid: "জমা",
  due: "বাকি",
  paymentMethod: "পেমেন্ট",
  cashier: "ক্যাশিয়ার",
  signature: "স্বাক্ষর",
  customerCopy: "গ্রাহক কপি",
  officeCopy: "অফিস কপি",
  duplicate: "DUPLICATE",
  cancelled: "বাতিল",
};
export const LABEL_KEYS = Object.keys(LABEL_DEFAULTS);

export const FONT_SIZE_MIN = 9;
export const FONT_SIZE_MAX = 18;

export const DEFAULT_INVOICE_TEMPLATE = {
  preset: "classic",
  paper: "", // ফাঁকা = ক্লিনিকের ডিফল্ট কাগজ (সেটিংসের printSize)
  logo: { mode: "theme", data: "" },
  clinicNameBn: "",
  clinicNameEn: "",
  tagline: "",
  address: "",
  phones: [],
  email: "",
  registration: "",
  headerText: "",
  footerText: "",
  notes: "",
  thankYou: "ধন্যবাদ",
  show: {
    patientAge: true, patientGender: true, patientPhone: true, doctor: true, referrer: true,
    discountPercent: true, discountDoctor: true, due: true, paymentMethod: true,
    qr: false, barcode: false, cashier: true, signature: true,
  },
  labels: { ...LABEL_DEFAULTS },
  style: { primaryColor: "", fontSize: 12, tableStyle: "grid" },
};

const clone = (v) => JSON.parse(JSON.stringify(v));

export const PRESETS = {
  classic: { paper: "A4", style: { fontSize: 12, tableStyle: "grid" }, show: { barcode: false, signature: true } },
  compact: { paper: "A5", style: { fontSize: 11, tableStyle: "lines" }, show: { signature: true, patientPhone: true } },
  modern: { paper: "A4", style: { fontSize: 12, tableStyle: "striped" }, show: { barcode: false, signature: true } },
  thermal: { paper: "thermal80", style: { fontSize: 11, tableStyle: "plain" }, show: { barcode: true, signature: false, patientPhone: false } },
};

/** প্রিসেট প্রয়োগ: শুধু কাগজ, স্টাইল ও কিছু টগল বদলায়; লেখা/লোগো/লেবেল অক্ষত */
export function applyPreset(config, key) {
  const preset = PRESETS[key];
  if (!preset) return config;
  const base = normalizeTemplateConfig(config).config;
  return {
    ...base,
    preset: key,
    paper: preset.paper,
    style: { ...base.style, ...preset.style },
    show: { ...base.show, ...preset.show },
  };
}

const LOGO_DATA_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function str(v, max, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.trim().slice(0, max);
}

/**
 * যেকোনো ইনপুট → পরিষ্কার, পূর্ণ কনফিগ (ডিফল্টের সাথে মিলিয়ে)। ভুল মান ডিফল্টে ফেরে আর errors এ জানায়।
 * ফল: { ok, config, errors[] }  (ok = কোনো ত্রুটি নেই)
 */
export function normalizeTemplateConfig(input) {
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const d = DEFAULT_INVOICE_TEMPLATE;
  const errors = [];
  const out = clone(d);

  out.preset = PRESET_KEYS.includes(src.preset) ? src.preset : d.preset;

  if (src.paper === "" || src.paper === undefined || src.paper === null) out.paper = "";
  else if (PAPER_SIZES.includes(src.paper)) out.paper = src.paper;
  else {
    errors.push("কাগজের মাপ ঠিক নয়");
    out.paper = d.paper;
  }

  const logoMode = src.logo?.mode;
  out.logo.mode = LOGO_MODES.includes(logoMode) ? logoMode : d.logo.mode;
  const logoData = typeof src.logo?.data === "string" ? src.logo.data : "";
  if (logoData) {
    if (logoData.length > 300_000) errors.push("লোগো খুব বড় (২০০KB এর নিচে দিন)");
    else if (!LOGO_DATA_RE.test(logoData)) errors.push("লোগো শুধু PNG/JPG/WebP চলবে");
    else out.logo.data = logoData;
  }
  if (out.logo.mode === "custom" && !out.logo.data) out.logo.mode = "theme";

  out.clinicNameBn = str(src.clinicNameBn, 120);
  out.clinicNameEn = str(src.clinicNameEn, 120);
  out.tagline = str(src.tagline, 160);
  out.address = str(src.address, 300);
  out.email = str(src.email, 120);
  out.registration = str(src.registration, 120);
  out.headerText = str(src.headerText, 300);
  out.footerText = str(src.footerText, 300);
  out.notes = str(src.notes, 600);
  out.thankYou = typeof src.thankYou === "string" ? str(src.thankYou, 120) : d.thankYou;

  if (Array.isArray(src.phones)) {
    out.phones = src.phones.map((p) => str(p, 30)).filter(Boolean).slice(0, 4);
  }

  for (const k of SHOW_KEYS) {
    out.show[k] = typeof src.show?.[k] === "boolean" ? src.show[k] : d.show[k];
  }
  for (const k of LABEL_KEYS) {
    const v = str(src.labels?.[k], 40);
    out.labels[k] = v || LABEL_DEFAULTS[k];
  }

  const color = src.style?.primaryColor;
  if (color === "" || color === undefined || color === null) out.style.primaryColor = "";
  else if (typeof color === "string" && COLOR_RE.test(color)) out.style.primaryColor = color.toLowerCase();
  else {
    errors.push("রং #RRGGBB আকারে দিন");
    out.style.primaryColor = "";
  }

  const fs = Number(src.style?.fontSize);
  if (src.style?.fontSize === undefined || src.style?.fontSize === null || src.style?.fontSize === "") out.style.fontSize = d.style.fontSize;
  else if (Number.isInteger(fs) && fs >= FONT_SIZE_MIN && fs <= FONT_SIZE_MAX) out.style.fontSize = fs;
  else {
    errors.push(`ফন্ট সাইজ ${FONT_SIZE_MIN} থেকে ${FONT_SIZE_MAX} এর মধ্যে দিন`);
    out.style.fontSize = d.style.fontSize;
  }

  out.style.tableStyle = TABLE_STYLES.includes(src.style?.tableStyle) ? src.style.tableStyle : d.style.tableStyle;

  return { ok: errors.length === 0, config: out, errors };
}

/** কাগজের মাপ → @page ও প্রস্থ (Pure)। paper অজানা হলে A4 */
export function paperSpec(paper) {
  switch (paper) {
    case "A5":
      return { key: "A5", page: "A5", margin: "8mm", widthMm: 148, narrow: false, thermal: false };
    case "thermal80":
      return { key: "thermal80", page: "80mm auto", margin: "3mm", widthMm: 80, narrow: true, thermal: true };
    case "thermal58":
      return { key: "thermal58", page: "58mm auto", margin: "2mm", widthMm: 58, narrow: true, thermal: true };
    default:
      return { key: "A4", page: "A4", margin: "10mm", widthMm: 210, narrow: false, thermal: false };
  }
}

/** টেমপ্লেটের কাগজ, না থাকলে ক্লিনিকের ডিফল্ট, না থাকলে A4 */
export function resolvePaper(templateConfig, clinicPrintSize) {
  if (PAPER_SIZES.includes(templateConfig?.paper)) return templateConfig.paper;
  if (PAPER_SIZES.includes(clinicPrintSize)) return clinicPrintSize;
  return "A4";
}
