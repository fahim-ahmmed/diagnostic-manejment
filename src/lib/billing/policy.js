// বিলিং নীতি (Pure): সেটিংস স্বাভাবিকীকরণ, ডিসকাউন্ট নিয়ম, পেমেন্ট/রিফান্ড যাচাই।
import { formatBDT, toBnDigits } from "../money.js";
import { isValidPercent } from "./calc.js";
import { COPY_LAYOUTS, PAYMENT_METHODS, PRINT_COPY_TYPES } from "./constants.js";

export const BILLING_DEFAULTS = {
  requireDiscountDoctor: true,
  maxDiscountPercent: 20,
  maxPercentByRole: { receptionist: 5, cashier: 5, clinic_admin: 100 },
  approvalRoles: ["clinic_admin"],
  printCopies: ["customer", "office"],
  copyLayout: "two-on-one-page",
};

const clone = (v) => JSON.parse(JSON.stringify(v));

function pct(v, fallback) {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return isValidPercent(n) ? n : fallback;
}

/** সংরক্ষিত সেটিংস (আংশিক/ভুল হতে পারে) + ডিফল্ট → নিরাপদ পূর্ণ সেটিংস */
export function resolveBillingSettings(stored = {}) {
  const s = stored && typeof stored === "object" ? stored : {};
  const out = clone(BILLING_DEFAULTS);

  if (typeof s.requireDiscountDoctor === "boolean") out.requireDiscountDoctor = s.requireDiscountDoctor;
  out.maxDiscountPercent = pct(s.maxDiscountPercent, out.maxDiscountPercent);

  if (s.maxPercentByRole && typeof s.maxPercentByRole === "object" && !Array.isArray(s.maxPercentByRole)) {
    const map = {};
    for (const [role, v] of Object.entries(s.maxPercentByRole)) {
      const n = pct(v, null);
      if (n !== null) map[role] = n;
    }
    out.maxPercentByRole = map; // সম্পূর্ণ বদল: তালিকায় না থাকা রোলের সীমা ০
  }
  if (Array.isArray(s.approvalRoles)) {
    out.approvalRoles = [...new Set(s.approvalRoles.filter((r) => typeof r === "string" && r))];
  }
  if (Array.isArray(s.printCopies)) {
    const copies = PRINT_COPY_TYPES.filter((c) => s.printCopies.includes(c)); // ক্রম: গ্রাহক, অফিস
    if (copies.length) out.printCopies = copies;
  }
  if (COPY_LAYOUTS.includes(s.copyLayout)) out.copyLayout = s.copyLayout;
  return out;
}

/** এই রোলের কার্যকর ডিসকাউন্ট সীমা = min(সর্বোচ্চ %, রোলের সীমা); তালিকায় না থাকলে ০ */
export function roleDiscountLimit(settings, role) {
  const roleLimit = settings.maxPercentByRole?.[role];
  const own = typeof roleLimit === "number" ? roleLimit : 0;
  return Math.min(settings.maxDiscountPercent, own);
}

const fail = (code, message) => ({ ok: false, code, message });

/**
 * ডিসকাউন্ট নীতি যাচাই (Pure)।
 * input: { percent, role, canDiscount, discountDoctorId, settings }
 * ফল: { ok:true, percent, needsApproval } | { ok:false, code, message }
 *  - needsApproval true মানে সীমার ওপরে, এবং এই রোল approvalRoles এ আছে (approvedBy রেকর্ড হবে)
 */
export function checkDiscountPolicy({ percent = 0, role, canDiscount = true, discountDoctorId, settings }) {
  const s = settings || BILLING_DEFAULTS;
  const p = percent === undefined || percent === null || percent === "" ? 0 : percent;

  if (!isValidPercent(p)) {
    return fail("invalid_percent", "ডিসকাউন্ট ০ থেকে ১০০ এর মধ্যে হতে হবে (সর্বোচ্চ ২ দশমিক ঘর)");
  }
  if (p === 0) return { ok: true, percent: 0, needsApproval: false };

  if (!canDiscount) return fail("discount_not_allowed", "ডিসকাউন্ট দেওয়ার অনুমতি আপনার নেই");

  if (s.requireDiscountDoctor && !discountDoctorId) {
    return fail("discount_doctor_required", "ডিসকাউন্ট দিতে হলে কোন ডাক্তারের লেখা ডিসকাউন্ট তা বাছুন");
  }

  const limit = roleDiscountLimit(s, role);
  if (p > limit) {
    if ((s.approvalRoles || []).includes(role)) {
      return { ok: true, percent: p, needsApproval: true };
    }
    return fail(
      "discount_over_limit",
      `আপনি সর্বোচ্চ ${toBnDigits(limit)}% ডিসকাউন্ট দিতে পারেন। এর বেশি দিতে হলে অনুমোদনকারী (যেমন অ্যাডমিন) দিয়ে বিল করান।`
    );
  }
  return { ok: true, percent: p, needsApproval: false };
}

const isPosInt = (n) => Number.isSafeInteger(n) && n > 0;

/** একটা পেমেন্ট লাইনের গঠন যাচাই: { amount(পয়সা), method } */
export function checkPaymentShape({ amount, method }) {
  if (!isPosInt(amount)) return fail("invalid_amount", "টাকার পরিমাণ ০ এর বেশি হতে হবে");
  if (!PAYMENT_METHODS.includes(method)) return fail("invalid_method", "পেমেন্টের মাধ্যম ঠিক নয়");
  return { ok: true };
}

/** নতুন পেমেন্টে অতিরিক্ত নেওয়া আটকায়। paid = এখন পর্যন্ত নিট জমা */
export function planPayment({ total, paid, amount }) {
  if (!isPosInt(amount)) return fail("invalid_amount", "টাকার পরিমাণ ০ এর বেশি হতে হবে");
  const due = Math.max(0, total - paid);
  if (amount > due) {
    return fail("overpayment", `বাকি আছে ${formatBDT(due)}, এর বেশি নেওয়া যাবে না`);
  }
  const newPaid = paid + amount;
  return { ok: true, newPaid, newDue: Math.max(0, total - newPaid) };
}

/** রিফান্ড জমার বেশি হতে পারে না */
export function planRefund({ total, paid, amount }) {
  if (!isPosInt(amount)) return fail("invalid_amount", "রিফান্ডের পরিমাণ ০ এর বেশি হতে হবে");
  if (amount > paid) {
    return fail("refund_exceeds_paid", `ফেরত দেওয়া যাবে সর্বোচ্চ ${formatBDT(paid)} (এখন পর্যন্ত জমা)`);
  }
  const newPaid = paid - amount;
  return { ok: true, newPaid, newDue: Math.max(0, total - newPaid) };
}

/** তৈরির সময়ের পেমেন্ট লাইনগুলোর যোগফল মোট ছাড়ালে বাতিল */
export function planInitialPayments({ total, lines = [] }) {
  let sum = 0;
  for (const l of lines) {
    const shape = checkPaymentShape(l);
    if (!shape.ok) return shape;
    sum += l.amount;
  }
  if (sum > total) return fail("overpayment", `মোট বিল ${formatBDT(total)}, এর বেশি জমা নেওয়া যাবে না`);
  return { ok: true, paid: sum, due: total - sum };
}

export function checkReason(reason, minLen = 3) {
  const r = String(reason ?? "").trim();
  if (r.length < minLen) return fail("reason_required", "কারণ লিখুন (কমপক্ষে ৩ অক্ষর)");
  if (r.length > 300) return fail("reason_too_long", "কারণ ৩০০ অক্ষরের মধ্যে লিখুন");
  return { ok: true, reason: r };
}
