// দৈনিক রিকনসিলিয়েশন চেক (Pure) — doc section 9.1।
// প্রতিটা চেক: { name, label, ok, expected, actual, diff, count, details[] }। details এ প্রতিটা অমিলের কারণ (সর্বোচ্চ ৫০)।
import { percentOf } from "../money.js";
import { normalizeInvoice, recomputeCommission, effectiveAmount, clawbackTotal } from "../referral/lifecycle.js";
import { groupDiscountsByDoctor } from "../referral/doctor-discounts.js";
import { cashExpectedByCounter } from "./cash.js";

const int = (v) => Math.trunc(Number(v) || 0);
const idStr = (v) => (v === null || v === undefined || v === "" ? "" : String(v));
const MAX_DETAILS = 50;

export const CHECK_LABELS = {
  invoice_balance: "ইনভয়েস মোট = পরিশোধ + বকেয়া (রিফান্ডসহ)",
  commission_totals: "কমিশন মোট ইনভয়েসের সাথে মিলছে",
  cash_closing: "ক্যাশ ক্লোজিং: প্রত্যাশিত বনাম গণনা করা নগদ",
  doctor_discounts: "ডাক্তার-ভিত্তিক ডিসকাউন্টের যোগফল = ইনভয়েসের ডিসকাউন্ট",
  commission_payouts: "কমিশন পেআউট = পরিশোধিত কমিশনের যোগফল",
};

function finish(name, expected, actual, mismatches) {
  return {
    name,
    label: CHECK_LABELS[name],
    ok: mismatches.length === 0,
    expected,
    actual,
    diff: actual - expected,
    count: mismatches.length,
    details: mismatches.slice(0, MAX_DETAILS),
  };
}
const m = (ref, message, expected, actual) => ({ ref, message, expected, actual, diff: int(actual) - int(expected) });

/** পেমেন্ট সারি থেকে ইনভয়েস অনুযায়ী নিট প্রাপ্তি (payment − refund) */
function netPaidByInvoice(payments) {
  const map = new Map();
  for (const p of payments) {
    const id = idStr(p.invoiceId);
    if (!id) continue;
    const a = Math.max(0, int(p.amount));
    if (p.type === "payment") map.set(id, (map.get(id) ?? 0) + a);
    else if (p.type === "refund") map.set(id, (map.get(id) ?? 0) - a);
  }
  return map;
}

/**
 * ইনভয়েস মোট = পরিশোধ + বকেয়া, যেখানে paid = Σ পেমেন্ট − Σ রিফান্ড (চুক্তি 5.2), due = max(0, total − paid)।
 * `payments` এ প্রতিটা ইনভয়েসের সব পেমেন্ট/রিফান্ড থাকতে হবে (শুধু একটা দিনের নয়)।
 * বাতিল ইনভয়েসে শুধু paid = Σ পেমেন্ট − Σ রিফান্ড মেলানো হয়।
 */
export function checkInvoiceBalances({ invoices = [], payments = [] } = {}) {
  const net = netPaidByInvoice(payments);
  const bad = [];
  let expected = 0;
  let actual = 0;
  for (const raw of invoices) {
    const inv = normalizeInvoice(raw);
    if (!inv?.id) continue;
    const netPaid = net.get(inv.id) ?? 0;
    if (inv.paid !== netPaid) bad.push(m(inv.invoiceNo || inv.id, "ইনভয়েসের paid পেমেন্ট−রিফান্ডের সাথে মেলে না", netPaid, inv.paid));
    if (inv.status === "cancelled") continue;
    const expectedDue = Math.max(0, inv.total - netPaid);
    if (inv.due !== expectedDue) bad.push(m(inv.invoiceNo || inv.id, "বকেয়া (due) = মোট − পরিশোধ নয়", expectedDue, inv.due));
    if (netPaid > inv.total) bad.push(m(inv.invoiceNo || inv.id, "পরিশোধ মোটের চেয়ে বেশি (ওভারপেমেন্ট)", inv.total, netPaid));
    expected += inv.total;
    actual += netPaid + inv.due;
  }
  return finish("invoice_balance", expected, actual, bad);
}

/**
 * ইনভয়েসের রেফারার থাকলে কমিশন রেকর্ড আছে ও সংরক্ষিত নীতি/রুলে আবার হিসাব করলে একই অঙ্ক আসে।
 * বাতিল ইনভয়েসের কমিশন void (বা paid হলে clawback দিয়ে ফেরতযোগ্য) হতে হবে।
 */
export function checkCommissions({ invoices = [], commissions = [], enabled = true } = {}) {
  if (!enabled) return finish("commission_totals", 0, 0, []);
  const byInvoice = new Map(commissions.map((c) => [idStr(c.invoiceId), c]));
  const bad = [];
  let expected = 0;
  let actual = 0;

  for (const raw of invoices) {
    const inv = normalizeInvoice(raw);
    if (!inv?.id || !inv.referrer) continue;
    const c = byInvoice.get(inv.id);
    const ref = inv.invoiceNo || inv.id;

    if (!c) {
      if (inv.status === "active") bad.push(m(ref, "রেফারার আছে কিন্তু কমিশন রেকর্ড নেই", 1, 0));
      continue;
    }
    if (idStr(c.referrerId) !== inv.referrer.referrerId) {
      bad.push(m(ref, "কমিশনের রেফারার ইনভয়েসের রেফারারের সাথে মেলে না", 0, 1));
    }

    if (inv.status === "cancelled") {
      let outstanding;
      if (c.status === "void") outstanding = 0;
      else if (c.status === "paid") outstanding = Math.max(0, int(c.paidAmount)) - clawbackTotal(c.recoveries);
      else outstanding = effectiveAmount(c);
      actual += outstanding;
      if (outstanding !== 0) bad.push(m(ref, "বাতিল ইনভয়েসের কমিশন void/ফেরতযোগ্য হয়নি", 0, outstanding));
      continue;
    }

    const refundedFully = int(c.invoiceTotal) > 0 && (c.refunds ?? []).reduce((a, r) => a + int(r.amount), 0) >= int(c.invoiceTotal);
    if (c.status === "void") {
      if (!refundedFully) bad.push(m(ref, "সক্রিয় ইনভয়েসের কমিশন void হয়ে আছে", 1, 0));
      continue;
    }
    const calc = recomputeCommission(c, raw);
    const exp = calc.amount + int(c.adjustment);
    const act = effectiveAmount(c);
    expected += exp;
    actual += act;
    if (calc.grossAmount !== int(c.grossAmount)) bad.push(m(ref, "কমিশন আবার হিসাব করলে অঙ্ক বদলায়", calc.grossAmount, int(c.grossAmount)));
    else if (exp !== act) bad.push(m(ref, "কমিশনের চূড়ান্ত অঙ্ক হিসাবের সাথে মেলে না", exp, act));
    if (int(c.discountShare) !== calc.discountShare) bad.push(m(ref, "ডিসকাউন্টের ডাক্তার-অংশ বদলে গেছে", calc.discountShare, int(c.discountShare)));
  }
  return finish("commission_totals", expected, actual, bad);
}

/**
 * দিনের ক্লোজড ক্লোজিংগুলো: সংরক্ষিত expected = পেমেন্ট থেকে আবার হিসাব; counted = expected।
 * expected = পেমেন্ট থেকে হিসাব করা মোট, actual = গণনা করা মোট।
 */
export function checkCashClosings({ closings = [], payments = [] } = {}) {
  const rows = new Map(cashExpectedByCounter(payments).map((r) => [r.counterId, r]));
  const bad = [];
  let expected = 0;
  let actual = 0;
  for (const c of closings) {
    if (c.status && c.status !== "closed") continue;
    const key = idStr(c.counterId);
    const recomputed = rows.get(key)?.expected ?? 0;
    expected += recomputed;
    actual += int(c.counted);
    if (int(c.expected) !== recomputed) {
      bad.push(m(`${c.date}/${c.counterLabel || key}`, "ক্লোজিংয়ের পরে পেমেন্ট বদলেছে: সংরক্ষিত প্রত্যাশিত নগদ এখনকার হিসাবের সাথে মেলে না", recomputed, int(c.expected)));
    }
    if (int(c.counted) !== recomputed) {
      bad.push(m(`${c.date}/${c.counterLabel || key}`, "গণনা করা নগদ প্রত্যাশিত নগদের সাথে মেলে না", recomputed, int(c.counted)));
    }
  }
  return finish("cash_closing", expected, actual, bad);
}

/**
 * ডাক্তার-ভিত্তিক ডিসকাউন্টের যোগফল = ইনভয়েসের ডিসকাউন্টের যোগফল।
 * অমিল ধরা পড়ে: ডাক্তার ছাড়া ডিসকাউন্ট (নীতি লঙ্ঘন) এবং amount ≠ percentOf(subtotal, percent)।
 */
export function checkDoctorDiscounts({ invoices = [], settings = {} } = {}) {
  const g = groupDiscountsByDoctor(invoices, settings);
  const bad = [];
  for (const raw of invoices) {
    const inv = normalizeInvoice(raw);
    if (!inv || inv.status !== "active") continue;
    const amount = inv.discount.amount ?? percentOf(inv.subtotal, inv.discount.percent);
    if (amount <= 0) continue;
    if (!inv.discount.doctorId) bad.push(m(inv.invoiceNo || inv.id, "ডিসকাউন্ট আছে কিন্তু কোনো ডাক্তারের নামে নয়", 0, amount));
    const formula = percentOf(inv.subtotal, inv.discount.percent);
    if (inv.discount.amount !== undefined && inv.discount.amount !== formula) {
      bad.push(m(inv.invoiceNo || inv.id, "ডিসকাউন্ট অঙ্ক = সাবটোটালের শতাংশ নয়", formula, inv.discount.amount));
    }
  }
  if (!g.sumsEqual) bad.push(m("sum", "ডাক্তার-ভিত্তিক যোগফল ইনভয়েসের মোট ডিসকাউন্টের সাথে মেলে না", g.totalDiscount, g.rowsTotal));
  return finish("doctor_discounts", g.totalDiscount, g.rowsTotal, bad);
}

/** দিনের পেআউট: amount = Σ(paidAmount) − Σ(recovery) এবং সব কমিশন paid ও এই পেআউটের */
export function checkPayouts({ payouts = [], commissions = [] } = {}) {
  const byId = new Map(commissions.map((c) => [idStr(c._id ?? c.id), c]));
  const bad = [];
  let expected = 0;
  let actual = 0;
  for (const p of payouts) {
    const pid = idStr(p._id ?? p.id);
    let gross = 0;
    for (const cid of p.commissionIds ?? []) {
      const c = byId.get(idStr(cid));
      if (!c) {
        bad.push(m(pid, `কমিশন ${idStr(cid)} পাওয়া যায়নি`, 1, 0));
        continue;
      }
      if (c.status !== "paid" || idStr(c.payoutId) !== pid) bad.push(m(`${pid}/${c.invoiceNo}`, "কমিশন এই পেআউটে paid হিসেবে চিহ্নিত নয়", 1, 0));
      gross += int(c.paidAmount);
    }
    const ded = (p.recoveries ?? []).reduce((a, r) => a + int(r.amount), 0);
    expected += gross - ded;
    actual += int(p.amount);
    if (gross - ded !== int(p.amount)) bad.push(m(pid, "পেআউটের অঙ্ক কমিশনগুলোর নেট যোগফলের সমান নয়", gross - ded, int(p.amount)));
  }
  return finish("commission_payouts", expected, actual, bad);
}

/** অমিলের "হাতের ছাপ": একই অমিল আবার চালালে একই; কারণ (reason) আগেরটাই থাকতে পারে */
export function mismatchSignature(checks) {
  return checks
    .filter((c) => !c.ok)
    .map((c) => `${c.name}:${c.diff}:${c.count}`)
    .sort()
    .join("|");
}

/**
 * input: { invoices, payments (ইনভয়েসগুলোর সব), commissions, closings, payouts, settings, enabled,
 *          dayPayments? (শুধু ওই দিনের), discountInvoices? (শুধু ওই দিনে তৈরি) }
 */
export function runChecks(input = {}) {
  const checks = [
    checkInvoiceBalances(input),
    checkCommissions(input),
    checkCashClosings({ closings: input.closings, payments: input.dayPayments ?? input.payments }),
    checkDoctorDiscounts({ invoices: input.discountInvoices ?? input.invoices, settings: input.settings }),
    checkPayouts({ payouts: input.payouts, commissions: input.payoutCommissions ?? input.commissions }),
  ];
  const mismatch = checks.some((c) => !c.ok);
  return { checks, status: mismatch ? "mismatch" : "ok", signature: mismatchSignature(checks) };
}

/** একটা নতুন চালানোর ফল + আগের রেকর্ড থেকে চূড়ান্ত অবস্থা (কারণ দেওয়া থাকলে একই অমিলে resolved থাকে) */
export function nextReconciliationState(result, previous) {
  if (result.status === "ok") return { status: "ok", reason: "", reasonBy: "", reasonAt: null, signature: "" };
  if (previous?.status === "resolved" && previous.signature === result.signature && previous.reason) {
    return { status: "resolved", reason: previous.reason, reasonBy: previous.reasonBy, reasonAt: previous.reasonAt, signature: result.signature };
  }
  return { status: "mismatch", reason: "", reasonBy: "", reasonAt: null, signature: result.signature };
}

export const MIN_REASON_LENGTH = 5;
export function validateReason(reason) {
  const r = String(reason ?? "").trim();
  if (r.length < MIN_REASON_LENGTH) return { ok: false, message: `কারণ লিখুন (কমপক্ষে ${MIN_REASON_LENGTH} অক্ষর)` };
  return { ok: true, reason: r.slice(0, 500) };
}
