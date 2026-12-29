// moduleSettings.sms এর ডিফল্ট ও মার্জ (Pure)
import { DEFAULT_TEMPLATES, TEMPLATE_KEYS } from "./render.js";

export const PROVIDER_NAMES = ["console", "bulksmsbd", "greenweb"];

export const PROVIDER_LABELS = {
  console: "Console (ডেভ/টেস্ট, আসল SMS যায় না)",
  bulksmsbd: "BulkSMSBD",
  greenweb: "Greenweb",
};

export const SMS_DEFAULTS = {
  provider: "console",
  senderId: "",
  // API key/secret: এখানে বা env তে (SMS_API_KEY / SMS_<PROVIDER>_API_KEY)। অডিট লগ ও API রেসপন্সে কখনো আসে না।
  secret: "",
  templates: DEFAULT_TEMPLATES,
};

/** সংরক্ষিত সেটিংসের সাথে ডিফল্ট মিলিয়ে সম্পূর্ণ সেটিংস (টেমপ্লেট ধরে ধরে মার্জ) */
export function mergeSmsSettings(saved = {}) {
  const s = saved && typeof saved === "object" ? saved : {};
  const templates = {};
  for (const key of TEMPLATE_KEYS) {
    const d = DEFAULT_TEMPLATES[key];
    const t = s.templates?.[key] ?? {};
    templates[key] = {
      enabled: typeof t.enabled === "boolean" ? t.enabled : d.enabled,
      text: typeof t.text === "string" && t.text.trim() ? t.text : d.text,
    };
  }
  return {
    provider: PROVIDER_NAMES.includes(s.provider) ? s.provider : SMS_DEFAULTS.provider,
    senderId: typeof s.senderId === "string" ? s.senderId : "",
    secret: typeof s.secret === "string" ? s.secret : "",
    templates,
  };
}

/** ক্লায়েন্টকে পাঠানোর ভিউ: secret কখনো নয়, শুধু আছে কিনা */
export function publicSmsSettings(merged) {
  const { secret, ...rest } = merged;
  return { ...rest, hasSecret: Boolean(secret) };
}
