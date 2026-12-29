// কমিশন পেআউট পরিকল্পনা (Pure)। নেট = Σ(চূড়ান্ত কমিশন) − Σ(recovery: ডাক্তার-কর্তন/clawback)।
import { effectiveAmount } from "./lifecycle.js";

const int = (v) => Math.trunc(Number(v) || 0);
const idStr = (v) => (v === null || v === undefined || v === "" ? "" : String(v));

export const MAX_PAYOUT_COMMISSIONS = 500;

/**
 * এই রেফারারের নামে যেসব recovery (pending) কাটা যায়:
 *  - clawback: তার নিজের paid কমিশনের (ইনভয়েস বাতিল/রিফান্ড)
 *  - discount_doctor: অন্য রেফারারের ইনভয়েসে, যেখানে ডিসকাউন্ট দিয়েছেন এই রেফারারের ডাক্তার
 */
export function eligibleRecoveries(commissions, { referrerId, doctorId = "" } = {}) {
  const rid = idStr(referrerId);
  const did = idStr(doctorId);
  const out = [];
  for (const c of commissions ?? []) {
    for (const r of c.recoveries ?? []) {
      if (r.status !== "pending") continue;
      const own = idStr(c.referrerId) === rid;
      const ok = (r.kind === "clawback" && own) || (r.kind === "discount_doctor" && !!did && idStr(r.doctorId) === did && !own);
      if (!ok) continue;
      out.push({
        commissionId: idStr(c._id ?? c.id),
        recoveryId: idStr(r._id ?? r.id),
        kind: r.kind,
        amount: int(r.amount),
        invoiceNo: c.invoiceNo ?? "",
        date: c.date ?? "",
      });
    }
  }
  return out;
}

/**
 * @returns {{ok:true, gross, deductions, net, paidAmounts}|{ok:false, code, message, net?}}
 * expectedAmount দিলে (UI যা দেখিয়েছে) তা সার্ভারের হিসাবের সাথে না মিললে প্রত্যাখ্যান (পুরনো স্ক্রিন ঠেকাতে)।
 */
export function planPayout({ commissions = [], recoveries = [], expectedAmount } = {}) {
  if (!commissions.length) return { ok: false, code: "no_commissions", message: "কোনো কমিশন বাছা হয়নি" };
  if (commissions.length > MAX_PAYOUT_COMMISSIONS) {
    return { ok: false, code: "too_many", message: `একবারে সর্বোচ্চ ${MAX_PAYOUT_COMMISSIONS}টি কমিশন` };
  }
  const seen = new Set();
  for (const c of commissions) {
    const id = idStr(c._id ?? c.id);
    if (seen.has(id)) return { ok: false, code: "duplicate", message: "একই কমিশন দুবার বাছা হয়েছে" };
    seen.add(id);
    if (c.status !== "due") return { ok: false, code: "not_due", message: `ইনভয়েস ${c.invoiceNo}: কমিশন বকেয়া নেই (${c.status})` };
  }
  const paidAmounts = {};
  let gross = 0;
  for (const c of commissions) {
    const e = effectiveAmount(c);
    paidAmounts[idStr(c._id ?? c.id)] = e;
    gross += e;
  }
  const deductions = recoveries.reduce((a, r) => a + int(r.amount), 0);
  const net = gross - deductions;
  if (net <= 0) {
    return { ok: false, code: "net_not_positive", message: "নেট পরিশোধযোগ্য অঙ্ক শূন্য বা ঋণাত্মক; আরও কমিশন বাছুন বা কর্তন বাদ দিন", net };
  }
  if (expectedAmount !== undefined && expectedAmount !== null && int(expectedAmount) !== net) {
    return { ok: false, code: "amount_mismatch", message: "অঙ্ক বদলে গেছে, পাতা রিফ্রেশ করে আবার চেষ্টা করুন", net };
  }
  return { ok: true, gross, deductions, net, paidAmounts };
}
