// রিপোর্টের pure অংশ: মাধ্যম অনুযায়ী দৈনিক কালেকশন সাজানো, ডাক্তার-ভিত্তিক ডিসকাউন্ট সারি, CSV সারি
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "./constants.js";
import { paisaToTakaString } from "../money.js";
import { isValidDateString } from "../catalog/schedule.js";

const emptyCell = () => ({ received: 0, refunded: 0, net: 0 });

/**
 * rows: [{ date, method, received, refunded }] (DB group ফল) → দিন অনুযায়ী, প্রতি মাধ্যমের নিট সহ
 * ফল: { days:[{ date, byMethod:{cash:{received,refunded,net},...}, received, refunded, net }], totals:{...} }
 */
export function pivotDailyCollection(rows = []) {
  const days = new Map();
  const totals = { byMethod: Object.fromEntries(PAYMENT_METHODS.map((m) => [m, emptyCell()])), received: 0, refunded: 0, net: 0 };

  for (const r of rows) {
    const method = PAYMENT_METHODS.includes(r.method) ? r.method : null;
    if (!method) continue;
    let day = days.get(r.date);
    if (!day) {
      day = { date: r.date, byMethod: Object.fromEntries(PAYMENT_METHODS.map((m) => [m, emptyCell()])), received: 0, refunded: 0, net: 0 };
      days.set(r.date, day);
    }
    const rec = Number(r.received) || 0;
    const ref = Number(r.refunded) || 0;
    for (const target of [day, totals]) {
      const cell = target.byMethod[method];
      cell.received += rec;
      cell.refunded += ref;
      cell.net += rec - ref;
      target.received += rec;
      target.refunded += ref;
      target.net += rec - ref;
    }
  }
  return { days: [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), totals };
}

/** DB group ফল → প্রদর্শনের সারি: গড় % দুই দশমিকে (শুধু দেখানোর জন্য, টাকার হিসাব নয়) */
export function doctorDiscountRows(groups = []) {
  return groups
    .map((g) => ({
      doctorId: g._id ? String(g._id) : "",
      doctorName: g._id ? g.doctorName || "(নাম নেই)" : "(ডাক্তার নির্দিষ্ট নয়)",
      invoices: g.invoices || 0,
      totalDiscount: g.totalDiscount || 0,
      totalSubtotal: g.totalSubtotal || 0,
      avgPercent: Math.round((Number(g.avgPercent) || 0) * 100) / 100,
    }))
    .sort((a, b) => b.totalDiscount - a.totalDiscount || a.doctorName.localeCompare(b.doctorName));
}

export function doctorDiscountCsv(rows) {
  return [
    ["ডাক্তার", "ইনভয়েস সংখ্যা", "মোট ডিসকাউন্ট (টাকা)", "গড় ডিসকাউন্ট %"],
    ...rows.map((r) => [r.doctorName, r.invoices, paisaToTakaString(r.totalDiscount), r.avgPercent]),
  ];
}

export function dailyCollectionCsv(pivot) {
  const head = ["তারিখ", ...PAYMENT_METHODS.map((m) => `${PAYMENT_METHOD_LABELS[m]} (টাকা)`), "মোট জমা", "মোট ফেরত", "নিট (টাকা)"];
  const line = (label, o) => [
    label,
    ...PAYMENT_METHODS.map((m) => paisaToTakaString(o.byMethod[m].net)),
    paisaToTakaString(o.received),
    paisaToTakaString(o.refunded),
    paisaToTakaString(o.net),
  ];
  return [head, ...pivot.days.map((d) => line(d.date, d)), line("মোট", pivot.totals)];
}

/** দুই YYYY-MM-DD এর মধ্যে দিনের ব্যবধান */
export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/** রিপোর্টের তারিখ সীমা: সর্বোচ্চ ৩৬৬ দিন (ভারী কোয়েরি ঠেকাতে) */
export function checkReportRange(from, to) {
  if (!isValidDateString(from) || !isValidDateString(to)) return { ok: false, message: "তারিখ ঠিক নয়" };
  if (from > to) return { ok: false, message: "শুরুর তারিখ শেষ তারিখের পরে হতে পারে না" };
  if (daysBetween(from, to) > 366) return { ok: false, message: "এক রিপোর্টে সর্বোচ্চ ৩৬৬ দিন দেখা যায়" };
  return { ok: true };
}
