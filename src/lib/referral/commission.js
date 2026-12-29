// কমিশন ইঞ্জিন (Pure): ইনভয়েস আইটেম + ডিসকাউন্ট + রেফারারের রুল + নীতি → কমিশন (পয়সায়)।
// সব শতাংশ হিসাব money.js এর percentOf দিয়ে; এখানে নতুন করে শতাংশের গণিত নেই।
import { percentOf } from "../money.js";
import { allocateLargestRemainder } from "./allocate.js";

export const COMMISSION_ON_VALUES = ["gross", "net"];
export const BORNE_BY_VALUES = ["clinic", "doctor", "shared"];

export const COMMISSION_DEFAULTS = Object.freeze({
  commissionOn: "net",
  discountBorneBy: "clinic",
  doctorSharePercent: 50,
});

// ক্যাটালগের বাইরের আইটেমের ছদ্ম-ক্যাটাগরি (রুল এডিটরে byCategory তে এই নামে শতাংশ দেওয়া যায়)
export const PACKAGE_CATEGORY = "প্যাকেজ";
export const VISIT_CATEGORY = "ভিজিট";
export const SERVICE_CATEGORY = "সার্ভিস";

export function normalizeCommissionSettings(raw = {}) {
  const r = raw && typeof raw === "object" ? raw : {};
  const commissionOn = COMMISSION_ON_VALUES.includes(r.commissionOn) ? r.commissionOn : COMMISSION_DEFAULTS.commissionOn;
  const discountBorneBy = BORNE_BY_VALUES.includes(r.discountBorneBy) ? r.discountBorneBy : COMMISSION_DEFAULTS.discountBorneBy;
  let share = Number(r.doctorSharePercent);
  if (!Number.isFinite(share)) share = COMMISSION_DEFAULTS.doctorSharePercent;
  share = Math.min(100, Math.max(0, share));
  return { commissionOn, discountBorneBy, doctorSharePercent: share };
}

function cleanPercent(p) {
  const n = Number(p);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}
const idStr = (v) => (v === null || v === undefined || v === "" ? "" : String(v));

export function normalizeRule(raw = {}) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    defaultPercent: cleanPercent(r.defaultPercent),
    byCategory: (r.byCategory ?? [])
      .filter((x) => x && String(x.category ?? "").trim() !== "")
      .map((x) => ({ category: String(x.category).trim(), percent: cleanPercent(x.percent) })),
    byTest: (r.byTest ?? []).filter((x) => x && idStr(x.testId)).map((x) => ({ testId: idStr(x.testId), percent: cleanPercent(x.percent) })),
    flat: (r.flat ?? [])
      .filter((x) => x && idStr(x.testId))
      .map((x) => ({ testId: idStr(x.testId), amount: Math.max(0, Math.trunc(Number(x.amount) || 0)) })),
  };
}

/** আইটেমের ক্যাটাগরি: টেস্টে ক্যালারের দেওয়া item.category, অন্যগুলোর ছদ্ম-ক্যাটাগরি */
export function itemCategory(item) {
  if (item?.type === "package") return PACKAGE_CATEGORY;
  if (item?.type === "visit") return VISIT_CATEGORY;
  if (item?.type === "service") return SERVICE_CATEGORY;
  return String(item?.category ?? "").trim();
}

/**
 * একটা আইটেমে কোন রুল খাটবে। অগ্রাধিকার (নির্দিষ্ট আগে):
 * flat(refId) > byTest(refId) > byCategory > defaultPercent।
 * স্পষ্ট 0% ও একটা রুল (ডিফল্টে পড়ে না): byTest/byCategory তে 0 দিলে কমিশন 0।
 */
export function resolveItemRule(item, rule) {
  const refId = idStr(item?.refId);
  if (refId) {
    const f = rule.flat.find((x) => x.testId === refId);
    if (f) return { kind: "flat", flat: f.amount, percent: 0 };
    const t = rule.byTest.find((x) => x.testId === refId);
    if (t) return { kind: "byTest", percent: t.percent };
  }
  const cat = itemCategory(item);
  if (cat) {
    const c = rule.byCategory.find((x) => x.category === cat);
    if (c) return { kind: "byCategory", percent: c.percent };
  }
  if (rule.defaultPercent > 0) return { kind: "default", percent: rule.defaultPercent };
  return { kind: "none", percent: 0 };
}

function itemQty(item) {
  const q = Math.trunc(Number(item?.qty));
  return Number.isFinite(q) && q >= 1 ? q : 1;
}
function itemAmount(item) {
  const a = Number(item?.amount);
  if (Number.isFinite(a)) return Math.max(0, Math.trunc(a));
  return Math.max(0, Math.trunc((Number(item?.unitPrice) || 0) * itemQty(item)));
}

/** ডিসকাউন্টের যে অংশ ডাক্তার বহন করে (নীতি অনুযায়ী) */
export function discountShareAmount(discountAmount, settings) {
  const s = normalizeCommissionSettings(settings);
  const d = Math.max(0, Math.trunc(Number(discountAmount) || 0));
  if (d === 0 || s.discountBorneBy === "clinic") return 0;
  if (s.discountBorneBy === "doctor") return d;
  return percentOf(d, s.doctorSharePercent);
}

/**
 * @param {object} p
 * @param {Array}  p.items     ইনভয়েস আইটেম ({type, refId, name, qty, unitPrice, amount, category?})
 * @param {object} p.discount  { percent, amount, doctorId, doctorName }
 * @param {object} p.rule      রেফারারের commissionRule
 * @param {object} p.settings  { commissionOn, discountBorneBy, doctorSharePercent }
 * @param {object} p.referrer  { doctorId? } (রেফারার নিজেই ডিসকাউন্ট-ডাক্তার কিনা বোঝার জন্য)
 *
 * ডিসকাউন্ট আইটেমে আনুপাতিক (largest remainder) বণ্টন হয়। commissionOn=net হলে বেস = আইটেম − বণ্টিত ডিসকাউন্ট।
 * ডিসকাউন্টের ডাক্তার-অংশ (doctor/shared) invoice.discount.doctorId এর ডাক্তারের কমিশন থেকে কাটা হয়:
 *  - রেফারার ও ডিসকাউন্ট-ডাক্তার একজন হলে: এই কমিশনের discountDeduction এ কাটা পড়ে।
 *  - ভিন্ন হলে: doctorDeduction এ আলাদা রাখা হয় (ওই ডাক্তারের নিজের payable থেকে পরে কাটা হবে); রেফারারের কমিশন অক্ষত।
 */
export function computeCommission({ items = [], discount = {}, rule = {}, settings = {}, referrer = {} } = {}) {
  const s = normalizeCommissionSettings(settings);
  const r = normalizeRule(rule);
  const warnings = [];

  const rows = (items ?? []).map((it, index) => ({ it, index, amount: itemAmount(it), qty: itemQty(it) }));
  const subtotal = rows.reduce((a, x) => a + x.amount, 0);

  let discountAmount;
  if (discount?.amount !== undefined && discount?.amount !== null && Number.isFinite(Number(discount.amount))) {
    discountAmount = Math.trunc(Number(discount.amount));
  } else {
    discountAmount = percentOf(subtotal, discount?.percent);
  }
  discountAmount = Math.min(subtotal, Math.max(0, discountAmount));

  const allocated = allocateLargestRemainder(discountAmount, rows.map((x) => x.amount));

  const lines = rows.map((x, i) => {
    const res = resolveItemRule(x.it, r);
    const allocatedDiscount = allocated[i];
    const base = s.commissionOn === "net" ? x.amount - allocatedDiscount : x.amount;
    const commission = res.kind === "flat" ? res.flat * x.qty : percentOf(base, res.percent);
    return {
      index: x.index,
      refId: idStr(x.it?.refId),
      name: String(x.it?.name ?? ""),
      category: itemCategory(x.it),
      qty: x.qty,
      amount: x.amount,
      allocatedDiscount,
      base,
      rule: res.kind,
      percent: res.kind === "flat" ? 0 : res.percent,
      flat: res.kind === "flat" ? res.flat : 0,
      commission,
    };
  });

  const base = lines.reduce((a, l) => a + l.base, 0);
  const grossAmount = lines.reduce((a, l) => a + l.commission, 0);

  const discountDoctorId = idStr(discount?.doctorId);
  let discountShare = discountShareAmount(discountAmount, s);
  if (discountShare > 0 && !discountDoctorId) {
    warnings.push("discount_doctor_missing"); // বহন করার ডাক্তার নেই: ক্লিনিক বহন করছে ধরা হলো
    discountShare = 0;
  }

  const referrerDoctorId = idStr(referrer?.doctorId);
  const sameDoctor = !!discountDoctorId && !!referrerDoctorId && discountDoctorId === referrerDoctorId;
  const discountDeduction = sameDoctor ? discountShare : 0;
  const doctorDeduction =
    !sameDoctor && discountShare > 0
      ? { doctorId: discountDoctorId, doctorName: String(discount?.doctorName ?? ""), amount: discountShare }
      : null;

  return {
    commissionOn: s.commissionOn,
    discountBorneBy: s.discountBorneBy,
    doctorSharePercent: s.doctorSharePercent,
    subtotal,
    discountAmount,
    items: lines,
    base,
    grossAmount,
    discountDoctorId,
    discountDoctorName: String(discount?.doctorName ?? ""),
    discountShare,
    discountDeduction,
    doctorDeduction,
    amount: grossAmount - discountDeduction, // ঋণাত্মক হতে পারে (কাটা > কমিশন); পেআউটে নেট ধরা হয়
    warnings,
  };
}
