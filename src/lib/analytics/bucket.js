// অ্যানালিটিক্সের Pure সাহায্যকারী: ঢাকার দিনের সীমা, দিনভিত্তিক বাকেট, টপ-N, নতুন/পুরনো রোগী, CSV।
// ডাটাবেস/Next নেই, তাই সরাসরি unit test করা যায়।
import { isValidDateString } from "../catalog/schedule.js";
import { addDays, todayDhaka } from "../opd/dates.js";
import { toCSV } from "../csv.js";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
export const MAX_RANGE_DAYS = 366;
export const DEFAULT_RANGE_DAYS = 30;

/** ঢাকার YYYY-MM-DD এর শুরুর মুহূর্ত (UTC Date): 2026-12-06 00:00 +06:00 = 2026-12-05T18:00Z */
export function dhakaDayStart(dateStr) {
  return new Date(new Date(`${dateStr}T00:00:00Z`).getTime() - DHAKA_OFFSET_MS);
}

/** [from, to] (দুই প্রান্তসহ ঢাকার দিন) → { start (অন্তর্ভুক্ত), end (বাদ) } UTC Date */
export function dhakaRangeBounds(from, to) {
  return { start: dhakaDayStart(from), end: dhakaDayStart(addDays(to, 1)) };
}

/** একটা মুহূর্ত ঢাকায় কোন তারিখ */
export function dhakaDateOf(dateLike) {
  return new Date(new Date(dateLike).getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000);
}

/**
 * from/to যাচাই। দুটোই না দিলে শেষ ৩০ দিন (আজসহ)। একটা দিলে অন্যটা ডিফল্ট।
 * ফেরত { ok, from, to, days } বা { ok:false, message }
 */
export function resolveRange(from, to, now = new Date(), maxDays = MAX_RANGE_DAYS) {
  const today = todayDhaka(now);
  const t = to || today;
  const f = from || addDays(t, -(DEFAULT_RANGE_DAYS - 1));
  if (!isValidDateString(f) || !isValidDateString(t)) return { ok: false, message: "তারিখ ঠিক নয়" };
  if (f > t) return { ok: false, message: "শুরুর তারিখ শেষ তারিখের পরে হতে পারে না" };
  const days = daysBetween(f, t) + 1;
  if (days > maxDays) return { ok: false, message: `সর্বোচ্চ ${maxDays} দিনের রেঞ্জ চলবে` };
  return { ok: true, from: f, to: t, days };
}

/** from..to এর সব তারিখ (দুই প্রান্তসহ) */
export function enumerateDates(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push(d);
    if (out.length > MAX_RANGE_DAYS + 1) break; // নিরাপত্তা
  }
  return out;
}

/**
 * ডাটাবেসের দিনভিত্তিক সারি ([{ date, ...fields }]) → রেঞ্জের প্রতিটা দিনের জন্য সারি (না থাকলে শূন্য)।
 * একই তারিখ একাধিকবার এলে যোগ হয়। fields = সংখ্যার ফিল্ডের নাম।
 */
export function fillDaily(rows, from, to, fields) {
  const byDate = new Map();
  for (const r of rows || []) {
    const cur = byDate.get(r.date) ?? Object.fromEntries(fields.map((f) => [f, 0]));
    for (const f of fields) cur[f] += Number(r[f]) || 0;
    byDate.set(r.date, cur);
  }
  return enumerateDates(from, to).map((date) => ({ date, ...(byDate.get(date) ?? Object.fromEntries(fields.map((f) => [f, 0]))) }));
}

/** পেমেন্ট/রিফান্ডের নিট পরিমাণ (পয়সা): রিফান্ড ঋণাত্মক */
export function netAmount(type, amount) {
  const a = Math.trunc(Number(amount) || 0);
  return type === "refund" ? -a : a;
}

/** সারির তালিকা থেকে মান অনুযায়ী শীর্ষ n; সমান হলে নামের ক্রমে; বাকিগুলো "অন্যান্য" এ (othersLabel দিলে) */
export function topN(rows, n, { by = "count", nameKey = "name", othersLabel } = {}) {
  const sorted = [...(rows || [])].sort((a, b) => (b[by] ?? 0) - (a[by] ?? 0) || String(a[nameKey] ?? "").localeCompare(String(b[nameKey] ?? "")));
  const head = sorted.slice(0, n);
  if (othersLabel && sorted.length > n) {
    const rest = sorted.slice(n);
    const others = { [nameKey]: othersLabel };
    for (const k of Object.keys(sorted[0])) if (typeof sorted[0][k] === "number") others[k] = rest.reduce((s, r) => s + (Number(r[k]) || 0), 0);
    head.push(others);
  }
  return head;
}

/**
 * নতুন বনাম পুরনো রোগী, দিনভিত্তিক।
 * visits: [{ date, patientId }] (একই দিনে একই রোগী একবার ধরা হয়)
 * createdDateById: { [patientId]: "YYYY-MM-DD" (ঢাকায় নিবন্ধনের তারিখ) }
 * নিবন্ধনের তারিখ == ভিজিটের তারিখ (বা পরে) হলে "নতুন"; আগে হলে "পুরনো"; অজানা হলে "পুরনো"।
 */
export function classifyVisits(visits, createdDateById, from, to) {
  const seen = new Set();
  const rows = [];
  for (const v of visits || []) {
    const key = `${v.date}|${v.patientId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const created = createdDateById?.[v.patientId];
    const isNew = created !== undefined && created >= v.date;
    rows.push({ date: v.date, new: isNew ? 1 : 0, returning: isNew ? 0 : 1 });
  }
  return fillDaily(rows, from, to, ["new", "returning"]);
}

export function sumField(rows, field) {
  return (rows || []).reduce((s, r) => s + (Number(r[field]) || 0), 0);
}

/** CSV টেক্সট (BOM সহ, যাতে Excel এ বাংলা ঠিক দেখায়) */
export function buildCsv(header, rows) {
  return `\uFEFF${toCSV([header, ...rows])}`;
}
