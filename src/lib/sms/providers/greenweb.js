// Greenweb (greenweb.com.bd) অ্যাডাপ্টার।
// ⚠ আসল API এর বিপরীতে পরীক্ষা করা হয়নি: ডকুমেন্টেশন অনুযায়ী লেখা। প্রোডাকশনের আগে একটা নিজের নম্বরে টেস্ট করুন।
// অনুমান: POST https://api.greenweb.com.bd/api.php, ফর্ম ফিল্ড token, to, message; সফল হলে রেসপন্স "Ok: ..." দিয়ে শুরু,
// ব্যর্থ হলে "Error: ...". এই গেটওয়েতে আলাদা sender id ফিল্ড নেই (অ্যাকাউন্টে বাঁধা), তাই senderId এখানে ব্যবহার হয় না।
import { fetchText, to880 } from "./http.js";

export const ENDPOINT = "https://api.greenweb.com.bd/api.php";

export function createGreenwebProvider({ apiKey, fetchImpl = globalThis.fetch } = {}) {
  return {
    name: "greenweb",
    async send({ to, text }) {
      if (!apiKey) return { ok: false, providerRef: null, error: "Greenweb token সেট করা নেই" };
      try {
        const body = new URLSearchParams({ token: apiKey, to: to880(to), message: text });
        const res = await fetchText(fetchImpl, ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
          body: body.toString(),
        });
        const reply = String(res.body || "").trim();
        if (res.ok && /^ok\b/i.test(reply)) return { ok: true, providerRef: reply.slice(0, 80), error: null };
        return { ok: false, providerRef: null, error: `Greenweb: ${reply.slice(0, 160) || `HTTP ${res.status}`}` };
      } catch (err) {
        return { ok: false, providerRef: null, error: `Greenweb নেটওয়ার্ক ত্রুটি: ${err?.name === "AbortError" ? "টাইমআউট" : err?.message || err}` };
      }
    },
  };
}

export default createGreenwebProvider;
