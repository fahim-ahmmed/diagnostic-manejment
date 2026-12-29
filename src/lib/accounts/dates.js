// ঢাকার (Asia/Dhaka, UTC+6, DST নেই) দিনের সীমা ও তারিখ-গ্রুপিং (Pure)
import { isValidDateString } from "../catalog/schedule.js";
import { addDays, todayDhaka } from "../opd/dates.js";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export { isValidDateString, addDays, todayDhaka };

/** Date → ঢাকার তারিখ (YYYY-MM-DD)। রাত ১২টার সীমা: UTC 18:00 = ঢাকার নতুন দিন */
export function dhakaDateOf(date) {
  return todayDhaka(date instanceof Date ? date : new Date(date));
}

/** ঢাকার একটা দিনের [start, end) UTC Date; যেমন 2026-12-05 → 2026-12-04T18:00Z .. 2026-12-05T18:00Z */
export function dhakaDayBounds(dateStr) {
  if (!isValidDateString(dateStr)) throw new Error(`তারিখ ঠিক নয়: ${dateStr}`);
  const startUtc = Date.parse(`${dateStr}T00:00:00Z`) - DHAKA_OFFSET_MS;
  return { start: new Date(startUtc), end: new Date(startUtc + DAY_MS) };
}

/** [from, to] (দুটোই অন্তর্ভুক্ত ঢাকার তারিখ) → [start, end) */
export function dhakaRangeBounds(from, to) {
  return { start: dhakaDayBounds(from).start, end: dhakaDayBounds(to).end };
}

export const monthOf = (dateStr) => String(dateStr).slice(0, 7);
export const yearOf = (dateStr) => String(dateStr).slice(0, 4);

export function isValidMonth(m) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m ?? ""));
}

/** "2026-02" → { from: "2026-02-01", to: "2026-02-28" } */
export function monthRange(month) {
  if (!isValidMonth(month)) throw new Error(`মাস ঠিক নয়: ${month}`);
  const from = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from, to: `${month}-${String(last).padStart(2, "0")}` };
}

export const GRANULARITIES = ["daily", "monthly", "yearly"];

export function bucketOf(dateStr, granularity) {
  if (granularity === "yearly") return yearOf(dateStr);
  if (granularity === "monthly") return monthOf(dateStr);
  return String(dateStr);
}

/** সর্বোচ্চ maxDays দিনের তারিখ-তালিকা (from..to) */
export function enumerateDates(from, to, maxDays = 400) {
  const out = [];
  if (!isValidDateString(from) || !isValidDateString(to) || from > to) return out;
  let d = from;
  while (d <= to && out.length < maxDays) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

/** তারিখ-পরিসর যাচাই + সীমা। ফাঁকা হলে ডিফল্ট দেওয়া হয়। */
export function normalizeRange({ from, to } = {}, { defaultFrom, defaultTo, maxDays = 3660 } = {}) {
  const f = isValidDateString(from) ? from : defaultFrom;
  const t = isValidDateString(to) ? to : defaultTo;
  if (!f || !t) return { ok: false, message: "তারিখ দিন" };
  if (f > t) return { ok: false, message: "শুরুর তারিখ শেষের তারিখের পরে হতে পারে না" };
  const days = Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${f}T00:00:00Z`)) / DAY_MS) + 1;
  if (days > maxDays) return { ok: false, message: "তারিখের পরিসর খুব বড়" };
  return { ok: true, from: f, to: t };
}
