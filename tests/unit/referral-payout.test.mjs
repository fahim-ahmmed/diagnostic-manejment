import test from "node:test";
import assert from "node:assert/strict";
import { planPayout, eligibleRecoveries, MAX_PAYOUT_COMMISSIONS } from "../../src/lib/referral/payout.js";
import { buildStatement, summarizeCommissions } from "../../src/lib/referral/statement.js";
import { groupDiscountsByDoctor, UNATTRIBUTED_KEY } from "../../src/lib/referral/doctor-discounts.js";
import { makeInvoice, item } from "../fixtures/referral-billing-fixtures.mjs";

const c = (id, amount, extra = {}) => ({ _id: id, invoiceNo: `INV-${id}`, status: "due", amount, adjustment: 0, referrerId: "r1", recoveries: [], ...extra });

test("planPayout: নেট = Σ চূড়ান্ত কমিশন − recovery", () => {
  const r = planPayout({
    commissions: [c("a", 5000), c("b", 3000, { adjustment: -500 })],
    recoveries: [{ amount: 1000 }],
    expectedAmount: 6500,
  });
  assert.equal(r.ok, true);
  assert.equal(r.gross, 7500);
  assert.equal(r.deductions, 1000);
  assert.equal(r.net, 6500);
  assert.deepEqual(r.paidAmounts, { a: 5000, b: 2500 });
});

test("planPayout: ঋণাত্মক কমিশন (ডাক্তার-কর্তন) অন্যটির সাথে নেট হয়", () => {
  const r = planPayout({ commissions: [c("a", 5000), c("n", -2000)] });
  assert.equal(r.net, 3000);
});

test("planPayout: প্রত্যাখ্যান — খালি, বকেয়া নয়, ডুপ্লিকেট, নেট ≤ 0, অঙ্ক বদলেছে", () => {
  assert.equal(planPayout({ commissions: [] }).code, "no_commissions");
  assert.equal(planPayout({ commissions: [c("a", 1, { status: "paid" })] }).code, "not_due");
  assert.equal(planPayout({ commissions: [c("a", 1), c("a", 1)] }).code, "duplicate");
  assert.equal(planPayout({ commissions: [c("a", 1000)], recoveries: [{ amount: 1000 }] }).code, "net_not_positive");
  assert.equal(planPayout({ commissions: [c("a", 1000)], expectedAmount: 999 }).code, "amount_mismatch");
  assert.equal(planPayout({ commissions: Array.from({ length: MAX_PAYOUT_COMMISSIONS + 1 }, (_, i) => c(String(i), 1)) }).code, "too_many");
});

test("eligibleRecoveries: নিজের clawback + ডাক্তার হিসেবে অন্যের ইনভয়েসের ডিসকাউন্ট কর্তন", () => {
  const list = [
    c("own", 100, { status: "paid", recoveries: [{ _id: "x1", kind: "clawback", amount: 700, status: "pending" }, { _id: "x2", kind: "clawback", amount: 50, status: "settled" }] }),
    c("foreign", 100, { referrerId: "r2", recoveries: [{ _id: "y1", kind: "discount_doctor", doctorId: "d1", amount: 400, status: "pending" }, { _id: "y2", kind: "discount_doctor", doctorId: "d9", amount: 90, status: "pending" }] }),
    c("foreignClaw", 100, { referrerId: "r2", status: "paid", recoveries: [{ _id: "z1", kind: "clawback", amount: 10, status: "pending" }] }),
  ];
  const got = eligibleRecoveries(list, { referrerId: "r1", doctorId: "d1" }).map((x) => [x.recoveryId, x.amount]);
  assert.deepEqual(got, [["x1", 700], ["y1", 400]]);
  // ডাক্তার-লিঙ্ক ছাড়া রেফারার ডিসকাউন্ট কর্তন পায় না
  assert.deepEqual(eligibleRecoveries(list, { referrerId: "r1" }).map((x) => x.recoveryId), ["x1"]);
});

test("summarizeCommissions: স্ট্যাটাস ও রেফারার অনুযায়ী; void বাদ", () => {
  const s = summarizeCommissions([
    c("a", 5000, { grossAmount: 5000 }),
    c("b", 3000, { referrerId: "r2", referrerName: "R2", grossAmount: 3000, status: "paid", paidAmount: 3000 }),
    c("v", 9999, { status: "void" }),
    c("d", 4000, { adjustment: -1000, grossAmount: 4000, discountDeduction: 0 }),
  ]);
  assert.equal(s.totals.count, 4);
  assert.equal(s.totals.due, 2);
  assert.equal(s.totals.paid, 1);
  assert.equal(s.totals.void, 1);
  assert.equal(s.totals.dueAmount, 8000);
  assert.equal(s.totals.paidAmount, 3000);
  assert.deepEqual(s.byReferrer.map((r) => [r.referrerId, r.dueAmount]), [["r1", 8000], ["r2", 0]]);
});

test("buildStatement: কমিশন, ডিসকাউন্ট কর্তন, নেট পরিশোধযোগ্য", () => {
  const referrer = { id: "r1", doctorId: "d1", name: "ডা. এক" };
  const own = [
    c("a", 2800, { date: "2026-12-02", base: 80000, grossAmount: 12800, discountDeduction: 10000 }),
    c("b", 5000, { date: "2026-12-01", base: 50000, grossAmount: 5000, discountDeduction: 0, status: "paid", paidAmount: 5000 }),
    c("v", 777, { date: "2026-12-03", status: "void", grossAmount: 777 }),
  ];
  const foreign = [c("f", 100, { referrerId: "r2", recoveries: [{ _id: "y", kind: "discount_doctor", doctorId: "d1", amount: 600, status: "pending" }] })];
  const st = buildStatement({ referrer, commissions: own, foreignCommissions: foreign, from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(st.lines.map((l) => l.invoiceNo), ["INV-b", "INV-a"]); // তারিখ অনুযায়ী, void বাদ
  assert.equal(st.totals.grossCommission, 17800);
  assert.equal(st.totals.discountDeduction, 10000);
  assert.equal(st.totals.netCommission, 7800);
  assert.equal(st.totals.alreadyPaid, 5000);
  assert.equal(st.totals.dueCommission, 2800);
  assert.equal(st.totals.recoveries, 600);
  assert.equal(st.totals.netPayable, 2200);
});

// ---- ডাক্তার-ভিত্তিক ডিসকাউন্ট ----
test("groupDiscountsByDoctor: ডাক্তার অনুযায়ী যোগফল = ইনভয়েসের ডিসকাউন্ট (বাতিল বাদ, ডাক্তার ছাড়া আলাদা)", () => {
  const mk = (price, pct, doc, extra = {}) => makeInvoice({ items: [item({ unitPrice: price })], discountPercent: pct, discountDoctorId: doc, discountDoctorName: doc ? `ডা. ${doc}` : "", ...extra });
  const invs = [
    mk(10000, 10, "d1"), // 1000
    mk(20000, 5, "d1"), // 1000
    mk(30000, 20, "d2"), // 6000
    mk(10000, 10, "d1", { status: "cancelled" }), // বাদ
    mk(10000, 0, ""), // ডিসকাউন্ট নেই
    mk(5000, 10, ""), // ডাক্তার ছাড়া: 500
  ];
  const g = groupDiscountsByDoctor(invs, { discountBorneBy: "shared", doctorSharePercent: 50 });
  assert.equal(g.totalDiscount, 8500);
  assert.equal(g.rowsTotal, 8500);
  assert.equal(g.sumsEqual, true);
  assert.equal(g.reconciled, false); // অনির্ধারিত ডিসকাউন্ট আছে
  assert.equal(g.unattributedTotal, 500);
  const d1 = g.rows.find((r) => r.doctorId === "d1");
  assert.equal(d1.discountTotal, 2000);
  assert.equal(d1.invoices, 2);
  assert.equal(d1.doctorBorne, 1000);
  assert.equal(g.rows.find((r) => r.doctorId === "d2").doctorBorne, 3000);
  assert.ok(g.rows.some((r) => r.unattributed && r.discountTotal === 500));
  assert.equal(UNATTRIBUTED_KEY, "__none__");
});

test("groupDiscountsByDoctor: সব ঠিক থাকলে reconciled=true; খালি তালিকা নিরাপদ", () => {
  const inv = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "d1", discountDoctorName: "ডা. এক" });
  assert.equal(groupDiscountsByDoctor([inv]).reconciled, true);
  const e = groupDiscountsByDoctor([]);
  assert.equal(e.totalDiscount, 0);
  assert.equal(e.reconciled, true);
});

test("groupDiscountsByDoctor: amount ≠ percentOf(subtotal, percent) হলে formulaDrift", () => {
  const inv = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "d1" });
  inv.discount.amount = 999;
  const g = groupDiscountsByDoctor([inv]);
  assert.equal(g.formulaDrift, 1);
  assert.equal(g.reconciled, false);
  assert.equal(g.sumsEqual, true);
});
