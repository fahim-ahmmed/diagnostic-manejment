// ইনভয়েসের সব হিসাব এখানেই (Pure, DB নেই)। টাকা পূর্ণসংখ্যা পয়সায়; শতাংশ শুধু percentOf দিয়ে।
import { percentOf } from "../money.js";
import { MAX_AMOUNT_PAISA, MAX_QTY } from "./constants.js";

/** শতাংশ বৈধ কিনা: সংখ্যা, 0..100, সর্বোচ্চ ২ দশমিক ঘর */
export function isValidPercent(p) {
  if (typeof p !== "number" || !Number.isFinite(p)) return false;
  if (p < 0 || p > 100) return false;
  return Math.abs(p * 100 - Math.round(p * 100)) < 1e-9;
}

export function normalizePercent(p) {
  if (p === undefined || p === null || p === "") return 0;
  const n = typeof p === "string" ? Number(p) : p;
  if (!isValidPercent(n)) throw new RangeError("শতাংশ ০ থেকে ১০০ এর মধ্যে, সর্বোচ্চ ২ দশমিক ঘর হতে হবে");
  return Math.round(n * 100) / 100;
}

function isPaisa(n) {
  return Number.isSafeInteger(n) && n >= 0 && n <= MAX_AMOUNT_PAISA;
}

/** একটা লাইনের পরিমাণ = unitPrice × qty (qty ডিফল্ট ১) */
export function calcLine({ unitPrice, qty = 1 }) {
  if (!isPaisa(unitPrice)) throw new RangeError("দাম পূর্ণসংখ্যা (পয়সায়) ও ঋণাত্মক নয় হতে হবে");
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > MAX_QTY) throw new RangeError("পরিমাণ ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে");
  const amount = unitPrice * qty;
  if (amount > MAX_AMOUNT_PAISA) throw new RangeError("অঙ্ক সীমা ছাড়িয়েছে");
  return amount;
}

/**
 * subtotal = Σ(unitPrice×qty); discountAmount = percentOf(subtotal, discountPercent);
 * taxable = subtotal − discountAmount; taxAmount = percentOf(taxable, taxPercent); total = taxable + taxAmount
 */
export function calcInvoice({ items = [], discountPercent = 0, taxPercent = 0 } = {}) {
  const lines = items.map((it) => {
    const qty = it.qty === undefined || it.qty === null ? 1 : it.qty;
    return { ...it, qty, amount: calcLine({ unitPrice: it.unitPrice, qty }) };
  });
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  if (subtotal > MAX_AMOUNT_PAISA) throw new RangeError("মোট অঙ্ক সীমা ছাড়িয়েছে");

  const dp = normalizePercent(discountPercent);
  const tp = normalizePercent(taxPercent);
  const discountAmount = percentOf(subtotal, dp);
  const taxable = subtotal - discountAmount;
  const taxAmount = percentOf(taxable, tp);
  const total = taxable + taxAmount;

  return { lines, subtotal, discountPercent: dp, discountAmount, taxable, taxPercent: tp, taxAmount, total };
}

/**
 * পেমেন্ট/রিফান্ডের তালিকা থেকে paid (নিট = পেমেন্ট − রিফান্ড) বের করে।
 * paid/due সবসময় এখান থেকেই হিসাব হয়, ক্লায়েন্টের দেওয়া মান বিশ্বাস করা হয় না।
 */
export function summarizePayments(payments = []) {
  let received = 0;
  let refunded = 0;
  for (const p of payments) {
    const a = Number(p.amount) || 0;
    if (p.type === "refund") refunded += a;
    else received += a;
  }
  return { received, refunded, paid: received - refunded };
}

/** due = total − paid, কখনো ঋণাত্মক নয় */
export function calcDue(total, paid) {
  return Math.max(0, total - paid);
}
