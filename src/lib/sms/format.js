// SMS UI এর ছোট ফরম্যাটার (Pure)
import { TEMPLATE_LABELS } from "./render.js";

export const STATUS_LABELS = { queued: "অপেক্ষমাণ", sent: "পাঠানো হয়েছে", failed: "ব্যর্থ" };
export const STATUS_CLASS = { queued: "text-warning-700", sent: "text-success-700", failed: "text-danger-600" };

export const templateLabel = (t) => TEMPLATE_LABELS[t] || (t === "manual" ? "ম্যানুয়াল" : t || "-");

/** ঢাকার সময়ে তারিখ-সময় (বাংলা) */
export function formatDhakaDateTime(d) {
  if (!d) return "-";
  return new Date(d).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });
}
