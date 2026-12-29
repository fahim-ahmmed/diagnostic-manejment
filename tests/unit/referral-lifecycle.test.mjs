import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCommissionRecord, planCancel, planRefund, effectiveAmount, clawbackTotal,
  normalizeInvoice, recomputeCommission, invoiceDhakaDate, withCategories,
} from "../../src/lib/referral/lifecycle.js";
import { makeInvoice, item, nextId } from "../fixtures/referral-billing-fixtures.mjs";

const NOW = new Date("2026-12-05T10:00:00Z");
const tA = nextId();
const tB = nextId();
const referrerId = nextId();

function fixtureInvoice(extra = {}) {
  return makeInvoice({
    items: [item({ refId: tA, unitPrice: 50000 }), item({ refId: tB, unitPrice: 30000 })],
    discountPercent: 10,
    discountDoctorId: "d1",
    discountDoctorName: "ডা. এক",
    referrer: { referrerId, name: "এজেন্ট", type: "agent" },
    ...extra,
  });
}
const agent = { _id: referrerId, name: "এজেন্ট", type: "agent", active: true, commissionRule: { defaultPercent: 10 } };

test("buildCommissionRecord: গোল্ডেন (80000, ১০% ডিসকাউন্ট=8000, net 10% → 7200)", () => {
  const inv = fixtureInvoice();
  assert.equal(inv.total, 72000);
  const r = buildCommissionRecord({ invoice: inv, referrer: agent, settings: {}, now: NOW });
  assert.equal(r.ok, true);
  const d = r.doc;
  assert.equal(d.invoiceId, inv._id);
  assert.equal(d.referrerId, referrerId);
  assert.equal(d.base, 72000);
  assert.equal(d.grossAmount, 7200);
  assert.equal(d.amount, 7200);
  assert.equal(d.discountDeduction, 0);
  assert.equal(d.status, "due");
  assert.equal(d.date, "2026-12-05");
  assert.equal(d.invoiceTotal, 72000);
  assert.deepEqual(d.policy, { commissionOn: "net", discountBorneBy: "clinic", doctorSharePercent: 50 });
  assert.deepEqual(d.recoveries, []);
});

test("buildCommissionRecord: ডাক্তার বহন + রেফারার ভিন্ন → recovery (pending) ও রেফারারের কমিশন অক্ষত", () => {
  const r = buildCommissionRecord({ invoice: fixtureInvoice(), referrer: agent, settings: { commissionOn: "gross", discountBorneBy: "doctor" }, now: NOW });
  assert.equal(r.doc.amount, 8000);
  assert.equal(r.doc.discountShare, 8000);
  assert.equal(r.doc.discountDeduction, 0);
  assert.equal(r.doc.recoveries.length, 1);
  assert.deepEqual({ ...r.doc.recoveries[0] }, { kind: "discount_doctor", doctorId: "d1", doctorName: "ডা. এক", amount: 8000, status: "pending" });
});

test("buildCommissionRecord: রেফারার নিজেই ডিসকাউন্ট-ডাক্তার → কমিশন থেকে কাটা, recovery নেই", () => {
  const doctorRef = { ...agent, type: "doctor", doctorId: "d1" };
  const r = buildCommissionRecord({ invoice: fixtureInvoice(), referrer: doctorRef, settings: { commissionOn: "gross", discountBorneBy: "doctor" }, now: NOW });
  assert.equal(r.doc.grossAmount, 8000);
  assert.equal(r.doc.discountDeduction, 8000);
  assert.equal(r.doc.amount, 0);
  assert.deepEqual(r.doc.recoveries, []);
});

test("buildCommissionRecord: প্রত্যাখ্যানের কারণ", () => {
  assert.equal(buildCommissionRecord({ invoice: null, referrer: agent }).reason, "invoice_missing");
  assert.equal(buildCommissionRecord({ invoice: fixtureInvoice({ referrer: null }), referrer: agent }).reason, "no_referrer");
  assert.equal(buildCommissionRecord({ invoice: fixtureInvoice({ status: "cancelled" }), referrer: agent }).reason, "invoice_cancelled");
  assert.equal(buildCommissionRecord({ invoice: fixtureInvoice(), referrer: null }).reason, "referrer_not_found");
});

test("buildCommissionRecord: টেস্টের ক্যাটাগরি catalog থেকে বসে (byCategory রুল কাজ করে)", () => {
  const inv = fixtureInvoice({ discountPercent: 0 });
  const ref = { ...agent, commissionRule: { defaultPercent: 10, byCategory: [{ category: "ইমেজিং", percent: 20 }] } };
  const r = buildCommissionRecord({ invoice: inv, referrer: ref, settings: {}, categoryByRefId: { [tB]: "ইমেজিং" }, now: NOW });
  // A: 10%×50000=5000, B: 20%×30000=6000
  assert.equal(r.doc.grossAmount, 11000);
  assert.deepEqual(withCategories(inv.items, { [tB]: "ইমেজিং" }).map((x) => x.category), [undefined, "ইমেজিং"]);
});

test("normalizeInvoice: Mongoose-এর মতো toObject() ও ObjectId-সদৃশ মান চলে", () => {
  const inv = fixtureInvoice();
  const wrapped = { toObject: () => ({ ...inv, _id: { toString: () => "abc" } }) };
  assert.equal(normalizeInvoice(wrapped).id, "abc");
  assert.equal(normalizeInvoice(null), null);
  assert.equal(normalizeInvoice({ _id: "x" }).status, "active");
});

test("invoiceDhakaDate: ঢাকার মধ্যরাতের সীমা (UTC 17:59 বনাম 18:00)", () => {
  assert.equal(invoiceDhakaDate({ createdAt: new Date("2026-12-04T17:59:59.999Z") }), "2026-12-04");
  assert.equal(invoiceDhakaDate({ createdAt: new Date("2026-12-04T18:00:00.000Z") }), "2026-12-05");
});

test("recomputeCommission: সংরক্ষিত স্ন্যাপশটে একই অঙ্ক (রুল পরে বদলালেও)", () => {
  const inv = fixtureInvoice();
  const { doc } = buildCommissionRecord({ invoice: inv, referrer: agent, settings: {}, now: NOW });
  const again = recomputeCommission(doc, inv);
  assert.equal(again.grossAmount, doc.grossAmount);
  assert.equal(again.amount, doc.amount);
});

// ---- বাতিল ----
const due = (extra = {}) => ({ status: "due", amount: 7200, adjustment: 0, refunds: [], recoveries: [], invoiceTotal: 72000, ...extra });

test("planCancel: due → void (+ অপেক্ষমাণ recovery void)", () => {
  const p = planCancel(due(), { reason: "ভুল", now: NOW });
  assert.equal(p.kind, "void");
  assert.equal(p.expectStatus, "due");
  assert.equal(p.set.status, "void");
  assert.equal(p.set.voidReason, "ভুল");
  assert.equal(p.voidPendingRecoveries, true);
});

test("planCancel: void আগেই → noop; অনুপস্থিত → none (idempotent)", () => {
  assert.equal(planCancel({ status: "void" }).kind, "noop");
  assert.equal(planCancel(null).kind, "none");
});

test("planCancel: paid → clawback (পরিশোধিত অঙ্ক); দ্বিতীয়বার চালালে noop", () => {
  const paid = due({ status: "paid", paidAmount: 7200 });
  const p = planCancel(paid, { now: NOW });
  assert.equal(p.kind, "clawback");
  assert.equal(p.expectStatus, "paid");
  assert.equal(p.pushRecovery.amount, 7200);
  assert.equal(p.pushRecovery.status, "pending");
  const again = planCancel({ ...paid, recoveries: [{ kind: "clawback", amount: 7200, status: "pending" }] }, { now: NOW });
  assert.equal(again.kind, "noop");
});

test("planCancel: paid কিন্তু অর্ধেক clawback আগেই হয়ে থাকলে বাকিটাই", () => {
  const paid = due({ status: "paid", paidAmount: 7200, recoveries: [{ kind: "clawback", amount: 1800, status: "settled" }] });
  assert.equal(planCancel(paid, { now: NOW }).pushRecovery.amount, 5400);
});

test("planCancel: paid, ঋণাত্মক/শূন্য paidAmount → clawback নেই", () => {
  assert.equal(planCancel(due({ status: "paid", paidAmount: -500 }), { now: NOW }).kind, "noop");
});

// ---- রিফান্ড ----
const inv72 = () => fixtureInvoice(); // total 72000
const pay = (amount, id) => ({ _id: id ?? nextId(), amount, type: "refund" });

test("planRefund: আংশিক (due) → আনুপাতিক সমন্বয়: 36000/72000 × 7200 = −3600", () => {
  const p = planRefund(due(), { invoice: inv72(), payment: pay(36000, "p1"), now: NOW });
  assert.equal(p.kind, "adjust");
  assert.equal(p.set.adjustment, -3600);
  assert.equal(p.pushRefund.paymentId, "p1");
  assert.equal(effectiveAmount({ amount: 7200, adjustment: p.set.adjustment }), 3600);
});

test("planRefund: একই paymentId দ্বিতীয়বার → noop (idempotent)", () => {
  const c = due({ refunds: [{ paymentId: "p1", amount: 36000 }], adjustment: -3600 });
  assert.equal(planRefund(c, { invoice: inv72(), payment: pay(36000, "p1"), now: NOW }).kind, "noop");
});

test("planRefund: মোট রিফান্ড = ইনভয়েস মোট হলে void", () => {
  const c = due({ refunds: [{ paymentId: "p1", amount: 36000 }], adjustment: -3600 });
  const p = planRefund(c, { invoice: inv72(), payment: pay(36000, "p2"), now: NOW });
  assert.equal(p.kind, "void");
  assert.equal(p.pushRefund.paymentId, "p2");
});

test("planRefund: বাতিল ইনভয়েসে রিফান্ড ইভেন্ট → void", () => {
  const p = planRefund(due(), { invoice: fixtureInvoice({ status: "cancelled" }), payment: pay(10, "p9"), now: NOW });
  assert.equal(p.kind, "void");
});

test("planRefund: paid + আংশিক → clawback delta; পরের রিফান্ডে শুধু বাড়তি অংশ", () => {
  const paid = due({ status: "paid", paidAmount: 7200 });
  const p1 = planRefund(paid, { invoice: inv72(), payment: pay(18000, "r1"), now: NOW });
  assert.equal(p1.kind, "adjust");
  assert.equal(p1.set.adjustment, -1800);
  assert.equal(p1.pushRecovery.amount, 1800);

  const after1 = { ...paid, adjustment: -1800, refunds: [{ paymentId: "r1", amount: 18000 }], recoveries: [{ kind: "clawback", amount: 1800, status: "pending" }] };
  assert.equal(clawbackTotal(after1.recoveries), 1800);
  const p2 = planRefund(after1, { invoice: inv72(), payment: pay(18000, "r2"), now: NOW });
  assert.equal(p2.set.adjustment, -3600);
  assert.equal(p2.pushRecovery.amount, 1800);
});

test("planRefund: void কমিশন/শূন্য অঙ্ক → noop; কমিশন নেই → none", () => {
  assert.equal(planRefund({ status: "void" }, { invoice: inv72(), payment: pay(100, "z") }).kind, "noop");
  assert.equal(planRefund(due(), { invoice: inv72(), payment: pay(0, "z") }).kind, "noop");
  assert.equal(planRefund(null, {}).kind, "none");
});

test("planRefund: ঋণাত্মক কমিশনে (কর্তন > কমিশন) সমন্বয় শূন্যের দিকে, -0 নয়", () => {
  const p = planRefund(due({ amount: -1000 }), { invoice: inv72(), payment: pay(36000, "n1"), now: NOW });
  assert.equal(p.set.adjustment, 500);
  const q = planRefund(due({ amount: 0 }), { invoice: inv72(), payment: pay(36000, "n2"), now: NOW });
  assert.ok(Object.is(q.set.adjustment, 0));
});
