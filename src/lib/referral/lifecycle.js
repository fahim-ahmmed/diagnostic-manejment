// কমিশনের জীবনচক্র (Pure): ইনভয়েস/রেফারার নরমালাইজ, কমিশন রেকর্ড তৈরি, বাতিল ও রিফান্ডের পরিকল্পনা।
// ডাটাবেসের কাজ handlers.js/service.js এ; এখানে শুধু "কী লিখতে হবে" ঠিক করা হয় (তাই ইউনিট টেস্ট করা যায়)।
import { todayDhaka } from "../opd/dates.js";
import { computeCommission, normalizeCommissionSettings, normalizeRule } from "./commission.js";
import { mulDivRound } from "./allocate.js";

const idStr = (v) => (v === null || v === undefined || v === "" ? "" : String(v));
const int = (v) => Math.trunc(Number(v) || 0);

/** Mongoose ডক/lean/ফিক্সচার যেটাই আসুক, কমিশনের দরকারি ফিল্ডে নরমালাইজ */
export function normalizeInvoice(raw) {
  if (!raw) return null;
  const o = typeof raw.toObject === "function" ? raw.toObject() : raw;
  const d = o.discount ?? {};
  const created = o.createdAt ? new Date(o.createdAt) : null;
  return {
    id: idStr(o._id ?? o.id),
    invoiceNo: String(o.invoiceNo ?? ""),
    items: Array.isArray(o.items) ? o.items : [],
    subtotal: int(o.subtotal),
    discount: {
      percent: Number(d.percent) || 0,
      amount: d.amount === undefined || d.amount === null ? undefined : int(d.amount),
      doctorId: idStr(d.doctorId),
      doctorName: String(d.doctorName ?? ""),
    },
    total: int(o.total),
    paid: int(o.paid),
    due: int(o.due),
    referrer: o.referrer && idStr(o.referrer.referrerId)
      ? { referrerId: idStr(o.referrer.referrerId), name: String(o.referrer.name ?? ""), type: String(o.referrer.type ?? "") }
      : null,
    status: o.status === "cancelled" ? "cancelled" : "active",
    createdAt: created && !Number.isNaN(created.getTime()) ? created : null,
  };
}

export function normalizeReferrer(raw) {
  if (!raw) return null;
  const o = typeof raw.toObject === "function" ? raw.toObject() : raw;
  return {
    id: idStr(o._id ?? o.id),
    name: String(o.name ?? ""),
    type: String(o.type ?? ""),
    doctorId: idStr(o.doctorId),
    active: o.active !== false,
    commissionRule: normalizeRule(o.commissionRule),
  };
}

/** ইনভয়েসের তারিখ (ঢাকা, YYYY-MM-DD) */
export function invoiceDhakaDate(invoice, now = new Date()) {
  return todayDhaka(invoice?.createdAt ?? now);
}

/** টেস্ট আইটেমে ক্যাটাগরি বসায় (catalogByRefId: { [testId]: category }) */
export function withCategories(items, categoryByRefId = {}) {
  return (items ?? []).map((it) => {
    if (it?.type === "test" && !it.category && it.refId && categoryByRefId[String(it.refId)]) {
      return { ...it, category: categoryByRefId[String(it.refId)] };
    }
    return it;
  });
}

/**
 * ইনভয়েস থেকে কমিশন রেকর্ড (নতুন ডক) বানায়।
 * ফেরত: { ok:false, reason } অথবা { ok:true, doc }
 */
export function buildCommissionRecord({ invoice, referrer, settings, categoryByRefId = {}, now = new Date() }) {
  const inv = normalizeInvoice(invoice);
  const ref = normalizeReferrer(referrer);
  if (!inv || !inv.id) return { ok: false, reason: "invoice_missing" };
  if (inv.status === "cancelled") return { ok: false, reason: "invoice_cancelled" };
  if (!inv.referrer) return { ok: false, reason: "no_referrer" };
  if (!ref || !ref.id) return { ok: false, reason: "referrer_not_found" };

  const policy = normalizeCommissionSettings(settings);
  const items = withCategories(inv.items, categoryByRefId);
  const calc = computeCommission({
    items,
    discount: inv.discount,
    rule: ref.commissionRule,
    settings: policy,
    referrer: { doctorId: ref.doctorId },
  });

  const recoveries = calc.doctorDeduction
    ? [{
        kind: "discount_doctor",
        doctorId: calc.doctorDeduction.doctorId,
        doctorName: calc.doctorDeduction.doctorName,
        amount: calc.doctorDeduction.amount,
        status: "pending",
      }]
    : [];

  return {
    ok: true,
    doc: {
      invoiceId: inv.id,
      invoiceNo: inv.invoiceNo,
      invoiceTotal: inv.total,
      referrerId: ref.id,
      referrerName: ref.name,
      referrerType: ref.type,
      referrerDoctorId: ref.doctorId || undefined,
      base: calc.base,
      grossAmount: calc.grossAmount,
      discountDeduction: calc.discountDeduction,
      amount: calc.amount,
      adjustment: 0,
      refunds: [],
      discountDoctorId: calc.discountDoctorId || undefined,
      discountDoctorName: calc.discountDoctorName,
      discountAmount: calc.discountAmount,
      discountShare: calc.discountShare,
      items: calc.items,
      policy: { commissionOn: policy.commissionOn, discountBorneBy: policy.discountBorneBy, doctorSharePercent: policy.doctorSharePercent },
      ruleSnapshot: ref.commissionRule,
      status: "due",
      recoveries,
      warnings: calc.warnings,
      date: invoiceDhakaDate(inv, now),
    },
  };
}

/** রিকনসিলিয়েশনের জন্য: সংরক্ষিত নীতি+রুল স্ন্যাপশট দিয়ে কমিশন আবার হিসাব করে */
export function recomputeCommission(commission, invoice) {
  const inv = normalizeInvoice(invoice);
  const stored = commission.items ?? [];
  const items = (inv?.items ?? []).map((it, i) => ({ ...it, category: it.category || stored[i]?.category || "" }));
  return computeCommission({
    items,
    discount: inv?.discount ?? {},
    rule: commission.ruleSnapshot ?? {},
    settings: commission.policy ?? {},
    referrer: { doctorId: commission.referrerDoctorId },
  });
}

/** চূড়ান্ত পরিমাণ = মূল কমিশন + সমন্বয় (সমন্বয় ≤ 0) */
export function effectiveAmount(c) {
  return int(c?.amount) + int(c?.adjustment);
}

/** বাতিল নয় এমন clawback এর মোট */
export function clawbackTotal(recoveries = []) {
  return (recoveries ?? []).filter((r) => r.kind === "clawback" && r.status !== "void").reduce((a, r) => a + int(r.amount), 0);
}

/**
 * ইনভয়েস বাতিল হলে কী হবে।
 *  - due  → void (অপেক্ষমাণ ডাক্তার-কর্তন recovery গুলোও void)
 *  - paid → কমিশন paid ই থাকে; পরিশোধিত অঙ্ক ফেরত পেতে clawback recovery (pending) যোগ হয়
 *  - void → noop
 */
export function planCancel(c, { reason = "ইনভয়েস বাতিল", now = new Date() } = {}) {
  if (!c) return { kind: "none" };
  if (c.status === "void") return { kind: "noop" };

  if (c.status === "due") {
    return {
      kind: "void",
      expectStatus: "due",
      set: { status: "void", voidReason: reason, voidedAt: now, cancelledAt: now },
      voidPendingRecoveries: true,
    };
  }

  // paid
  const target = Math.max(0, int(c.paidAmount));
  const delta = target - clawbackTotal(c.recoveries);
  const plan = {
    kind: delta > 0 ? "clawback" : "noop",
    expectStatus: "paid",
    set: { cancelledAt: c.cancelledAt ?? now, voidReason: reason },
    voidPendingRecoveries: true,
  };
  if (delta > 0) plan.pushRecovery = { kind: "clawback", amount: delta, status: "pending", note: reason };
  return plan;
}

/**
 * রিফান্ড (payment.refunded) এ কী হবে। একই paymentId দুবার এলে noop।
 * পূর্ণ রিফান্ড/বাতিল ইনভয়েস → বাতিলের মতো। আংশিক → কমিশন আনুপাতিক কমে (adjustment)।
 */
export function planRefund(c, { invoice, payment, now = new Date() } = {}) {
  if (!c) return { kind: "none" };
  if (c.status === "void") return { kind: "noop" };

  const inv = normalizeInvoice(invoice);
  const p = payment && typeof payment.toObject === "function" ? payment.toObject() : payment ?? {};
  const amount = Math.max(0, int(p.amount));
  const paymentId = idStr(p._id ?? p.id) || `${inv?.id}:${amount}:${p.createdAt ? new Date(p.createdAt).getTime() : "x"}`;
  if ((c.refunds ?? []).some((r) => r.paymentId === paymentId)) return { kind: "noop" };
  if (amount === 0) return { kind: "noop" };

  const refundEntry = { paymentId, amount, at: now };
  const priorRefunded = (c.refunds ?? []).reduce((a, r) => a + int(r.amount), 0);
  const refundedTotal = priorRefunded + amount;
  const total = int(c.invoiceTotal) || inv?.total || 0;

  if (inv?.status === "cancelled" || (total > 0 && refundedTotal >= total)) {
    const cancel = planCancel(c, { reason: inv?.status === "cancelled" ? "ইনভয়েস বাতিল" : "পূর্ণ রিফান্ড", now });
    return { ...cancel, kind: cancel.kind === "noop" ? "record" : cancel.kind, pushRefund: refundEntry };
  }
  if (total <= 0) return { kind: "noop" };

  const adjustment = 0 - capMulDiv(c.amount, refundedTotal, total);
  const plan = { kind: "adjust", expectStatus: c.status, set: { adjustment }, pushRefund: refundEntry, voidPendingRecoveries: false };

  if (c.status === "paid") {
    const effNow = int(c.amount) + adjustment;
    const target = Math.max(0, int(c.paidAmount)) - Math.max(0, effNow);
    const delta = Math.max(0, target) - clawbackTotal(c.recoveries);
    if (delta > 0) plan.pushRecovery = { kind: "clawback", amount: delta, status: "pending", note: "আংশিক রিফান্ড" };
  }
  return plan;
}

function capMulDiv(amount, num, den) {
  return mulDivRound(amount, Math.min(num, den), den);
}
