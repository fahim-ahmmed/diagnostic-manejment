// SMS টেমপ্লেট: প্লেসহোল্ডার রেন্ডার ও যাচাই (Pure)

export const PLACEHOLDERS = ["patientName", "serialNo", "doctorName", "date", "invoiceNo", "due"];

export const PLACEHOLDER_HELP = {
  patientName: "রোগীর নাম",
  serialNo: "সিরিয়াল নম্বর",
  doctorName: "ডাক্তারের নাম",
  date: "তারিখ",
  invoiceNo: "ইনভয়েস নম্বর",
  due: "বাকি টাকা",
};

export const TEMPLATE_KEYS = ["appointment_created", "report_ready", "due_reminder"];

export const TEMPLATE_LABELS = {
  appointment_created: "সিরিয়াল নিশ্চিতকরণ",
  report_ready: "রিপোর্ট প্রস্তুত",
  due_reminder: "বাকি টাকার রিমাইন্ডার (ম্যানুয়াল)",
};

// কোন টেমপ্লেটে কোন প্লেসহোল্ডারের মান আসে (সেটিংস পেজে সাহায্যের জন্য)
export const TEMPLATE_AVAILABLE = {
  appointment_created: ["patientName", "serialNo", "doctorName", "date"],
  report_ready: ["patientName", "invoiceNo", "date"],
  due_reminder: ["patientName", "invoiceNo", "due", "date"],
};

export const DEFAULT_TEMPLATES = {
  appointment_created: {
    enabled: true,
    text: "{patientName}, {doctorName} এর সিরিয়াল নিশ্চিত। সিরিয়াল নং {serialNo}, তারিখ {date}।",
  },
  report_ready: {
    enabled: true,
    text: "{patientName}, আপনার রিপোর্ট (ইনভয়েস {invoiceNo}) প্রস্তুত। রিপোর্ট সংগ্রহ করুন।",
  },
  due_reminder: {
    enabled: true,
    text: "{patientName}, ইনভয়েস {invoiceNo} এ আপনার বাকি {due}। অনুগ্রহ করে পরিশোধ করুন।",
  },
};

const TOKEN_RE = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

/**
 * টেমপ্লেটের {name} গুলো মান দিয়ে বদলায়।
 * - এক পাসে বদলানো হয়, তাই মানের ভেতরে "{x}" থাকলে সেটা আবার বদলায় না।
 * - পরিচিত প্লেসহোল্ডারের মান না থাকলে ফাঁকা স্ট্রিং বসে।
 * - অপরিচিত {name} যেমন আছে তেমনই থাকে (ভুল চোখে পড়ার জন্য)।
 */
export function renderTemplate(text, values = {}) {
  return String(text ?? "").replace(TOKEN_RE, (match, name) => {
    if (!PLACEHOLDERS.includes(name)) return match;
    const v = values?.[name];
    return v === null || v === undefined ? "" : String(v);
  });
}

/** টেমপ্লেটে ব্যবহৃত প্লেসহোল্ডারের নাম (ক্রমানুসারে, অনন্য) */
export function placeholdersIn(text) {
  const found = [];
  for (const m of String(text ?? "").matchAll(TOKEN_RE)) if (!found.includes(m[1])) found.push(m[1]);
  return found;
}

/** { ok, unknown[], message } : অপরিচিত প্লেসহোল্ডার থাকলে ok=false */
export function validateTemplateText(text) {
  const s = String(text ?? "");
  if (!s.trim()) return { ok: false, unknown: [], message: "টেমপ্লেট ফাঁকা রাখা যাবে না" };
  const unknown = placeholdersIn(s).filter((n) => !PLACEHOLDERS.includes(n));
  if (unknown.length) {
    return { ok: false, unknown, message: `অজানা প্লেসহোল্ডার: ${unknown.map((n) => `{${n}}`).join(", ")}` };
  }
  return { ok: true, unknown: [], message: "" };
}
