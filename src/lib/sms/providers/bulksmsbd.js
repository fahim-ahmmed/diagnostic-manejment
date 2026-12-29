// BulkSMSBD (bulksmsbd.net) অ্যাডাপ্টার।
// ⚠ আসল API এর বিপরীতে পরীক্ষা করা হয়নি: ডকুমেন্টেশন অনুযায়ী লেখা। প্রোডাকশনের আগে একটা নিজের নম্বরে টেস্ট করুন।
// অনুমান: POST https://bulksmsbd.net/api/smsapi, ফর্ম ফিল্ড api_key, senderid, number, message, type=text,
// সফল হলে JSON এ response_code = 202। বাংলা টেক্সট UTF-8 এ পাঠানো হয়।
import { fetchText, to880 } from "./http.js";

export const ENDPOINT = "https://bulksmsbd.net/api/smsapi";

// গেটওয়ের কিছু পরিচিত ত্রুটি কোড (ডকুমেন্টেশন অনুযায়ী, অপরীক্ষিত)
const ERROR_CODES = {
  1002: "sender id ঠিক নয়",
  1003: "api key বা sender id ফাঁকা",
  1005: "ফোন নম্বর ঠিক নয়",
  1006: "অ্যাকাউন্টে ব্যালেন্স নেই",
  1007: "ব্যালেন্স কম",
  1011: "ইউজার পাওয়া যায়নি",
  1032: "IP অনুমোদিত নয়",
};

export function createBulkSmsBdProvider({ apiKey, senderId, fetchImpl = globalThis.fetch } = {}) {
  return {
    name: "bulksmsbd",
    async send({ to, text }) {
      if (!apiKey) return { ok: false, providerRef: null, error: "BulkSMSBD api key সেট করা নেই" };
      if (!senderId) return { ok: false, providerRef: null, error: "Sender ID সেট করা নেই" };
      try {
        const body = new URLSearchParams({ api_key: apiKey, type: "text", number: to880(to), senderid: senderId, message: text });
        const res = await fetchText(fetchImpl, ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
          body: body.toString(),
        });
        let data = null;
        try { data = JSON.parse(res.body); } catch { /* JSON নয় */ }
        const code = Number(data?.response_code);
        if (res.ok && code === 202) return { ok: true, providerRef: String(data?.message_id ?? data?.success_message ?? "bulksmsbd"), error: null };
        const reason = ERROR_CODES[code] || data?.error_message || data?.message || res.body?.slice(0, 160) || `HTTP ${res.status}`;
        return { ok: false, providerRef: null, error: `BulkSMSBD: ${reason}${code ? ` (code ${code})` : ""}` };
      } catch (err) {
        return { ok: false, providerRef: null, error: `BulkSMSBD নেটওয়ার্ক ত্রুটি: ${err?.name === "AbortError" ? "টাইমআউট" : err?.message || err}` };
      }
    },
  };
}

export default createBulkSmsBdProvider;
