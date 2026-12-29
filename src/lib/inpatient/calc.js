// ভর্তি রোগীর বেড-দিন ও চূড়ান্ত বিলের বিশুদ্ধ হিসাব (Pure: কোনো DB/Next ইমপোর্ট নেই)।
// সব টাকা পূর্ণসংখ্যা পয়সায়; শতাংশ হিসাব সবসময় src/lib/money.js এর percentOf() দিয়ে।
import { percentOf } from "../money.js";
import { todayDhaka } from "../opd/dates.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(v) {
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error(`অবৈধ তারিখ/সময়: ${v}`);
  return d;
}

/** দুটি YYYY-MM-DD (Asia/Dhaka) তারিখের মধ্যে ক্যালেন্ডার দিনের পার্থক্য (end - start) */
export function dhakaDateDiffDays(startDateStr, endDateStr) {
  const [sy, sm, sd] = String(startDateStr).split("-").map(Number);
  const [ey, em, ed] = String(endDateStr).split("-").map(Number);
  const s = Date.UTC(sy, sm - 1, sd);
  const e = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((e - s) / DAY_MS));
}

/**
 * একটা বেড-স্টে (start -> end) এর দিন সংখ্যা।
 * - mode = "calendar_night": Asia/Dhaka ক্যালেন্ডার রাতের সংখ্যা (midnight পার হলে ১ রাত)।
 *   (একই দিনে ভর্তি-ডিসচার্জ হলে buildBedStayCharges সর্বনিম্ন ১ দিন ধরে)
 * - mode = "per_24h": প্রতি ২৪ ঘণ্টা ব্লক (অতিরিক্ত সময় > graceMinutes হলে পরের দিন যোগ)।
 */
export function computeSegmentDays(startAt, endAt, { mode = "calendar_night", graceMinutes = 0 } = {}) {
  const start = toDate(startAt);
  const end = toDate(endAt);
  if (end.getTime() <= start.getTime()) return 0;

  if (mode === "per_24h") {
    const diffMs = end.getTime() - start.getTime();
    const graceMs = Math.max(0, Math.trunc(Number(graceMinutes) || 0)) * 60 * 1000;
    const wholeDays = Math.floor(diffMs / DAY_MS);
    const remMs = diffMs - wholeDays * DAY_MS;
    if (wholeDays === 0) return 1;
    return remMs > graceMs ? wholeDays + 1 : wholeDays;
  }

  // default: calendar_night in Asia/Dhaka
  const startDay = todayDhaka(start);
  const endDay = todayDhaka(end);
  return dhakaDateDiffDays(startDay, endDay);
}

/**
 * ভর্তি, ট্রান্সফার ইতিহাস ও শেষ সময় থেকে প্রতিটি বেডের সেগমেন্ট এবং ভাড়া তৈরি করে।
 * নিয়ম:
 *  - calendar_night: প্রতিটি সেগমেন্ট তার ঢাকার ক্যালেন্ডার রাত পায়। একই দিনে ট্রান্সফার হলে
 *    আগের বেডে ০ রাত (ডাবল চার্জ হয় না), পরের বেড সেই রাত পায়। পুরো ভর্তিতে মোট রাত ০ হলে
 *    (একই দিনে ভর্তি ও ডিসচার্জ) শেষ বেডে ন্যূনতম ১ দিন চার্জ হয়।
 *  - per_24h: প্রতিটি সেগমেন্ট তার সময়কাল অনুযায়ী ২৪ ঘণ্টা ব্লকে হিসাব হয় (সময়ের পার্থক্য > 0 হলে ন্যূনতম ১ দিন)।
 */
export function buildBedStayCharges({
  admittedAt,
  dischargedAt = null,
  now = new Date(),
  currentBed = { bedId: "", bedLabel: "", dailyCharge: 0 },
  transfers = [],
  mode = "calendar_night",
  graceMinutes = 0,
}) {
  const start = toDate(admittedAt);
  const end = toDate(dischargedAt || now);
  const effectiveEnd = end.getTime() < start.getTime() ? start : end;

  const sortedTransfers = [...(transfers || [])]
    .filter((t) => t && t.transferredAt)
    .sort((a, b) => toDate(a.transferredAt).getTime() - toDate(b.transferredAt).getTime());

  const segments = [];
  let cursor = start;

  for (const t of sortedTransfers) {
    const tAt = toDate(t.transferredAt);
    const segEnd = tAt.getTime() < cursor.getTime() ? cursor : tAt.getTime() > effectiveEnd.getTime() ? effectiveEnd : tAt;
    segments.push({
      bedId: String(t.fromBedId || ""),
      bedLabel: t.fromBedLabel || "",
      dailyCharge: Math.max(0, Math.trunc(Number(t.fromDailyCharge) || 0)),
      from: cursor,
      to: segEnd,
    });
    cursor = segEnd;
  }

  segments.push({
    bedId: String(currentBed.bedId || ""),
    bedLabel: currentBed.bedLabel || "",
    dailyCharge: Math.max(0, Math.trunc(Number(currentBed.dailyCharge) || 0)),
    from: cursor,
    to: effectiveEnd,
  });

  const rows = segments.map((seg) => {
    const days = computeSegmentDays(seg.from, seg.to, { mode, graceMinutes });
    return {
      ...seg,
      fromDate: todayDhaka(seg.from),
      toDate: todayDhaka(seg.to),
      days,
      amount: days * seg.dailyCharge,
    };
  });

  // পুরো ভর্তির জন্য ন্যূনতম ১ দিন চার্জ (যেমন একই দিনে ভর্তি ও ডিসচার্জ)
  const totalDays = rows.reduce((s, r) => s + r.days, 0);
  if (totalDays === 0 && rows.length > 0) {
    const last = rows[rows.length - 1];
    last.days = 1;
    last.amount = last.dailyCharge;
  }

  const totalBedCharge = rows.reduce((s, r) => s + r.amount, 0);
  return {
    mode,
    rows,
    totalDays: rows.reduce((s, r) => s + r.days, 0),
    totalBedCharge,
  };
}

/**
 * চূড়ান্ত বিল হিসাব (Pure)।
 * সূত্র:
 *  subtotal = bedChargesTotal + manualChargesTotal
 *  discountAmount = percentOf(subtotal, discountPercent)
 *  taxable = subtotal - discountAmount
 *  taxAmount = percentOf(taxable, taxPercent)
 *  total = taxable + taxAmount
 *  due = max(0, total - advancesTotal)
 *  refundDue = max(0, advancesTotal - total)
 *
 * invoiceItems[]: Phase 4 createInvoice এর জন্য 'service' আইটেম (শুধু amount > 0 বা qty > 0)
 * invoicePayments[]: createInvoice এ পাস করার জন্য অগ্রিম (মোট total এর মধ্যে সীমাবদ্ধ, যাতে overpayment এরর না হয়)
 */
export function calcFinalBill({
  bedRows = [],
  charges = [],
  advances = [],
  discountPercent = 0,
  taxPercent = 0,
}) {
  const discPct = Number(discountPercent) || 0;
  const taxPct = Number(taxPercent) || 0;
  if (discPct < 0 || discPct > 100) throw new Error("ডিসকাউন্ট ০–১০০% এর মধ্যে হতে হবে");
  if (taxPct < 0 || taxPct > 100) throw new Error("ভ্যাট ০–১০০% এর মধ্যে হতে হবে");

  const bedChargesTotal = (bedRows || []).reduce((s, r) => s + Math.max(0, Math.trunc(Number(r.days) || 0)) * Math.max(0, Math.trunc(Number(r.dailyCharge) || 0)), 0);

  const normalizedCharges = (charges || []).map((c) => {
    const unitPrice = Math.max(0, Math.trunc(Number(c.amount) || 0));
    const qty = Math.max(1, Math.trunc(Number(c.qty) || 1));
    return {
      date: c.date || "",
      type: c.type || "service",
      name: String(c.name || "").trim() || "সেবা",
      unitPrice,
      qty,
      total: unitPrice * qty,
    };
  });
  const manualChargesTotal = normalizedCharges.reduce((s, c) => s + c.total, 0);

  const subtotal = bedChargesTotal + manualChargesTotal;
  const discountAmount = percentOf(subtotal, discPct);
  const taxable = subtotal - discountAmount;
  const taxAmount = percentOf(taxable, taxPct);
  const total = taxable + taxAmount;

  const normalizedAdvances = (advances || []).map((a) => ({
    receiptNo: a.receiptNo || "",
    amount: Math.max(0, Math.trunc(Number(a.amount) || 0)),
    method: a.method || "cash",
    txnRef: a.txnRef || "",
    date: a.date || "",
  }));
  const advancesTotal = normalizedAdvances.reduce((s, a) => s + a.amount, 0);

  const diff = total - advancesTotal;
  const due = diff > 0 ? diff : 0;
  const refundDue = diff < 0 ? -diff : 0;

  // Phase 4 createInvoice এর জন্য service আইটেম তালিকা
  const invoiceItems = [];
  for (const r of bedRows || []) {
    const days = Math.max(0, Math.trunc(Number(r.days) || 0));
    const rate = Math.max(0, Math.trunc(Number(r.dailyCharge) || 0));
    if (days > 0) {
      invoiceItems.push({
        type: "service",
        name: `বেড ভাড়া (${r.bedLabel || "বেড"} · ${r.fromDate} – ${r.toDate})`,
        unitPrice: rate,
        qty: days,
      });
    }
  }
  for (const c of normalizedCharges) {
    invoiceItems.push({
      type: "service",
      name: c.name,
      unitPrice: c.unitPrice,
      qty: c.qty,
    });
  }

  // createInvoice এ অগ্রিম পেমেন্ট পাস (মোট বিল total এর বেশি হলে cap করা হয়; বাড়তিটা refundDue)
  const invoicePayments = [];
  let remaining = total;
  for (const a of normalizedAdvances) {
    if (remaining <= 0 || a.amount <= 0) break;
    const take = Math.min(a.amount, remaining);
    invoicePayments.push({
      amount: take,
      method: a.method,
      txnRef: a.txnRef || a.receiptNo || "",
    });
    remaining -= take;
  }

  return {
    bedChargesTotal,
    manualChargesTotal,
    subtotal,
    discountPercent: discPct,
    discountAmount,
    taxPercent: taxPct,
    taxAmount,
    total,
    advancesTotal,
    due,
    refundDue,
    invoiceItems,
    invoicePayments,
  };
}

/** OT সময় ওভারল্যাপ যাচাই (Pure): HH:MM ফরম্যাট */
export function timesOverlap(startA, endA, startB, endB) {
  return String(startA) < String(endB) && String(startB) < String(endA);
}
