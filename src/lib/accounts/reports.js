// হিসাবের রিপোর্ট (Pure): আয়-ব্যয়, লাভ-ক্ষতি, বকেয়া তালিকা, রেফারার payable, CSV সারি।
// আয় = নগদ-ভিত্তিক (cash basis): গৃহীত পেমেন্ট − রিফান্ড। কমিশন খরচ ধরা হয় পেআউটের দিনে।
import { bucketOf, dhakaDateOf, enumerateDates } from "./dates.js";
import { effectiveAmount } from "../referral/lifecycle.js";
import { eligibleRecoveries } from "../referral/payout.js";
import { toCSV } from "../csv.js";
import { paisaToTakaString } from "../money.js";

const int = (v) => Math.trunc(Number(v) || 0);

/**
 * @param payments  পেমেন্ট সারি বা DB গ্রুপ: { date, method, type, amount, count? }
 * @param expenses  { date, category, amount }
 * @param payouts   { date, amount }  (কমিশন পেআউট)
 */
export function buildIncomeExpense({ payments = [], expenses = [], payouts = [], granularity = "monthly", from, to } = {}) {
  const rows = new Map();
  // from/to দেওয়া থাকলে পরিসরের বাইরের সারি উপেক্ষা (তারিখ YYYY-MM-DD, স্ট্রিং তুলনা চলে)
  const inRange = (d) => (!from || d >= from) && (!to || d <= to);
  const get = (date) => {
    const key = bucketOf(date, granularity);
    let r = rows.get(key);
    if (!r) {
      r = { key, received: 0, refunds: 0, income: 0, expense: 0, commissionPaid: 0, totalOut: 0, profit: 0 };
      rows.set(key, r);
    }
    return r;
  };

  if (granularity === "daily" && from && to) for (const d of enumerateDates(from, to, 400)) get(d);

  for (const p of payments) {
    if (p.type !== "payment" && p.type !== "refund") continue;
    if (!inRange(p.date)) continue;
    const r = get(p.date);
    const a = Math.max(0, int(p.amount));
    if (p.type === "payment") r.received += a;
    else r.refunds += a;
  }
  for (const e of expenses) if (inRange(e.date)) get(e.date).expense += Math.max(0, int(e.amount));
  for (const p of payouts) if (inRange(p.date)) get(p.date).commissionPaid += Math.max(0, int(p.amount));

  const list = [...rows.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
  const totals = { received: 0, refunds: 0, income: 0, expense: 0, commissionPaid: 0, totalOut: 0, profit: 0 };
  for (const r of list) {
    r.income = r.received - r.refunds;
    r.totalOut = r.expense + r.commissionPaid;
    r.profit = r.income - r.totalOut;
    for (const k of Object.keys(totals)) totals[k] += r[k];
  }
  return { granularity, rows: list, totals };
}

/** লাভ-ক্ষতি: আয় (পদ্ধতি অনুযায়ী), খরচ (ক্যাটাগরি অনুযায়ী), কমিশন পেআউট, মুনাফা */
export function buildProfitLoss({ payments = [], expenses = [], payouts = [] } = {}) {
  const byMethod = {};
  let received = 0;
  let refunds = 0;
  for (const p of payments) {
    const a = Math.max(0, int(p.amount));
    const m = p.method || "other";
    byMethod[m] ??= { received: 0, refunds: 0, net: 0 };
    if (p.type === "payment") {
      received += a;
      byMethod[m].received += a;
    } else if (p.type === "refund") {
      refunds += a;
      byMethod[m].refunds += a;
    }
  }
  for (const m of Object.values(byMethod)) m.net = m.received - m.refunds;

  const byCategory = {};
  let expenseTotal = 0;
  for (const e of expenses) {
    const a = Math.max(0, int(e.amount));
    byCategory[e.category || "অন্যান্য"] = (byCategory[e.category || "অন্যান্য"] ?? 0) + a;
    expenseTotal += a;
  }
  const commissionPaid = payouts.reduce((s, p) => s + Math.max(0, int(p.amount)), 0);
  const income = received - refunds;
  return {
    income: { received, refunds, net: income, byMethod },
    expenses: { total: expenseTotal, byCategory },
    commissionPaid,
    profit: income - expenseTotal - commissionPaid,
  };
}

/** বকেয়া তালিকা: due > 0 এর active ইনভয়েস, বড় বকেয়া আগে */
export function buildDueList(invoices = [], today) {
  const rows = invoices
    .filter((i) => i.status !== "cancelled" && int(i.due) > 0)
    .map((i) => {
      const date = i.createdAt ? dhakaDateOf(i.createdAt) : "";
      const ageDays = date && today ? Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000)) : 0;
      return {
        id: String(i._id ?? i.id ?? ""),
        invoiceNo: i.invoiceNo ?? "",
        date,
        patientName: i.patient?.name ?? "",
        patientPhone: i.patient?.phone ?? "",
        total: int(i.total),
        paid: int(i.paid),
        due: int(i.due),
        ageDays,
      };
    })
    .sort((a, b) => b.due - a.due);
  return { rows, totalDue: rows.reduce((s, r) => s + r.due, 0), count: rows.length };
}

/** রেফারার অনুযায়ী পরিশোধযোগ্য: বকেয়া কমিশন − pending recovery (নিজের clawback + ডাক্তার হিসেবে ডিসকাউন্ট কর্তন) */
export function buildReferrerPayables({ commissions = [], referrers = [] } = {}) {
  const live = commissions.filter((c) => c.status !== "void");
  const rows = referrers.map((r) => {
    const id = String(r._id ?? r.id);
    const mine = live.filter((c) => String(c.referrerId) === id && c.status === "due");
    const dueCommission = mine.reduce((s, c) => s + effectiveAmount(c), 0);
    const recoveries = eligibleRecoveries(commissions, { referrerId: id, doctorId: r.doctorId ? String(r.doctorId) : "" });
    const recoveryTotal = recoveries.reduce((s, x) => s + x.amount, 0);
    return {
      referrerId: id,
      name: r.name,
      type: r.type,
      dueCount: mine.length,
      dueCommission,
      recoveries: recoveryTotal,
      netPayable: dueCommission - recoveryTotal,
    };
  });
  const filtered = rows.filter((r) => r.dueCount > 0 || r.recoveries > 0).sort((a, b) => b.netPayable - a.netPayable);
  return { rows: filtered, totalNetPayable: filtered.reduce((s, r) => s + r.netPayable, 0) };
}

// CSV এ টাকা সংখ্যা (Number) হিসেবে যায়: স্ট্রিং "-125" হলে csv.js ফর্মুলা-ইনজেকশন রক্ষায় শুরুতে ' বসাত।
// (paisaToTakaString ঋণাত্মকে ভুল দেয়, তাই চিহ্ন আলাদা করা হয়েছে)
const t = (p) => {
  const n = int(p);
  return Number((n < 0 ? "-" : "") + paisaToTakaString(Math.abs(n)));
};

export function incomeExpenseCsv(report) {
  const head = ["সময়", "প্রাপ্তি", "রিফান্ড", "নিট আয়", "খরচ", "কমিশন পরিশোধ", "মোট ব্যয়", "লাভ/ক্ষতি"];
  const body = report.rows.map((r) => [r.key, t(r.received), t(r.refunds), t(r.income), t(r.expense), t(r.commissionPaid), t(r.totalOut), t(r.profit)]);
  const x = report.totals;
  return toCSV([head, ...body, ["মোট", t(x.received), t(x.refunds), t(x.income), t(x.expense), t(x.commissionPaid), t(x.totalOut), t(x.profit)]]);
}

export function profitLossCsv(pl) {
  const rows = [["বিবরণ", "টাকা"], ["প্রাপ্তি", t(pl.income.received)], ["রিফান্ড", t(pl.income.refunds)], ["নিট আয়", t(pl.income.net)]];
  for (const [m, v] of Object.entries(pl.income.byMethod)) rows.push([`  আয় (${m})`, t(v.net)]);
  for (const [c, v] of Object.entries(pl.expenses.byCategory)) rows.push([`খরচ: ${c}`, t(v)]);
  rows.push(["মোট খরচ", t(pl.expenses.total)], ["কমিশন পরিশোধ", t(pl.commissionPaid)], ["লাভ/ক্ষতি", t(pl.profit)]);
  return toCSV(rows);
}

export function dueListCsv(d) {
  return toCSV([
    ["ইনভয়েস", "তারিখ", "রোগী", "ফোন", "মোট", "পরিশোধিত", "বকেয়া", "দিন"],
    ...d.rows.map((r) => [r.invoiceNo, r.date, r.patientName, r.patientPhone, t(r.total), t(r.paid), t(r.due), r.ageDays]),
    ["মোট বকেয়া", "", "", "", "", "", t(d.totalDue), ""],
  ]);
}

export function payablesCsv(p) {
  return toCSV([
    ["রেফারার", "ধরন", "বকেয়া কমিশন (সংখ্যা)", "বকেয়া কমিশন", "কর্তন/ফেরতযোগ্য", "নেট পরিশোধযোগ্য"],
    ...p.rows.map((r) => [r.name, r.type, r.dueCount, t(r.dueCommission), t(r.recoveries), t(r.netPayable)]),
    ["মোট", "", "", "", "", t(p.totalNetPayable)],
  ]);
}

export function doctorDiscountsCsv(g) {
  return toCSV([
    ["ডাক্তার", "ইনভয়েস", "সাবটোটাল", "ডিসকাউন্ট", "ডাক্তার-বহন (নীতি অনুযায়ী)"],
    ...g.rows.map((r) => [r.doctorName, r.invoices, t(r.subtotal), t(r.discountTotal), t(r.doctorBorne)]),
    ["মোট", g.invoiceCount, "", t(g.totalDiscount), ""],
  ]);
}

export function commissionsCsv(list) {
  return toCSV([
    ["তারিখ", "ইনভয়েস", "রেফারার", "বেস", "মোট কমিশন", "ডিসকাউন্ট কর্তন", "সমন্বয়", "নেট", "অবস্থা"],
    ...list.map((c) => [c.date, c.invoiceNo, c.referrerName, t(c.base), t(c.grossAmount), t(c.discountDeduction), t(c.adjustment ?? 0), t(effectiveAmount(c)), c.status]),
  ]);
}

export function expensesCsv(list) {
  return toCSV([
    ["তারিখ", "ক্যাটাগরি", "টাকা", "পদ্ধতি", "নোট", "এন্ট্রি করেছেন"],
    ...list.map((e) => [e.date, e.category, t(e.amount), e.method, e.note ?? "", e.createdByName ?? ""]),
  ]);
}
