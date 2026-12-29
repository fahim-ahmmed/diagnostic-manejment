import test from "node:test";
import assert from "node:assert/strict";
import {
  checkInvoiceBalances, checkCommissions, checkCashClosings, checkDoctorDiscounts, checkPayouts,
  runChecks, mismatchSignature, nextReconciliationState, validateReason, MIN_REASON_LENGTH,
} from "../../src/lib/accounts/reconcile.js";
import { buildCommissionRecord } from "../../src/lib/referral/lifecycle.js";
import { makeInvoice, makePayment, item, nextId } from "../fixtures/referral-billing-fixtures.mjs";

const NOW = new Date("2026-12-05T10:00:00Z");

// ---- ইনভয়েস ব্যালেন্স ----
test("invoice_balance: ঠিক থাকলে ok (আংশিক পরিশোধ + রিফান্ডসহ)", () => {
  const inv = makeInvoice({ items: [item({ unitPrice: 100000 })], paid: 60000 }); // total 100000, due 40000
  const pays = [
    makePayment({ invoiceId: inv._id, amount: 80000 }),
    makePayment({ invoiceId: inv._id, type: "refund", amount: 20000 }),
  ];
  const r = checkInvoiceBalances({ invoices: [inv], payments: pays });
  assert.equal(r.ok, true);
  assert.equal(r.expected, 100000);
  assert.equal(r.actual, 100000);
  assert.equal(r.diff, 0);
});

test("invoice_balance: paid বনাম পেমেন্ট অমিল, ভুল due ও ওভারপেমেন্ট ধরা পড়ে", () => {
  const a = makeInvoice({ items: [item({ unitPrice: 100000 })], paid: 100000 });
  const b = makeInvoice({ items: [item({ unitPrice: 50000 })], paid: 0 });
  b.due = 49000; // ভুল
  const c = makeInvoice({ items: [item({ unitPrice: 10000 })], paid: 12000 });
  const r = checkInvoiceBalances({
    invoices: [a, b, c],
    payments: [makePayment({ invoiceId: a._id, amount: 90000 }), makePayment({ invoiceId: c._id, amount: 12000 })],
  });
  assert.equal(r.ok, false);
  const msgs = r.details.map((d) => d.message).join("|");
  assert.match(msgs, /paid পেমেন্ট−রিফান্ডের সাথে মেলে না/);
  assert.match(msgs, /বকেয়া \(due\)/);
  assert.match(msgs, /ওভারপেমেন্ট/);
  assert.equal(r.details.find((d) => d.message.includes("paid পেমেন্ট")).diff, 10000);
});

test("invoice_balance: বাতিল ইনভয়েসে শুধু paid = পেমেন্ট − রিফান্ড", () => {
  const inv = makeInvoice({ items: [item({ unitPrice: 10000 })], paid: 0, status: "cancelled" });
  inv.due = 0;
  const ok = checkInvoiceBalances({ invoices: [inv], payments: [makePayment({ invoiceId: inv._id, amount: 10000 }), makePayment({ invoiceId: inv._id, type: "refund", amount: 10000 })] });
  assert.equal(ok.ok, true);
  const bad = checkInvoiceBalances({ invoices: [inv], payments: [makePayment({ invoiceId: inv._id, amount: 10000 })] });
  assert.equal(bad.ok, false);
});

// ---- কমিশন ----
const refId = nextId();
const agent = { _id: nextId(), name: "এজেন্ট", type: "agent", active: true, commissionRule: { defaultPercent: 10 } };
function invWithReferrer(extra = {}) {
  return makeInvoice({
    items: [item({ refId, unitPrice: 50000 }), item({ unitPrice: 30000 })],
    discountPercent: 10, discountDoctorId: "d1", discountDoctorName: "ডা. এক",
    referrer: { referrerId: agent._id, name: agent.name, type: "agent" },
    ...extra,
  });
}
const commissionFor = (inv, settings = {}) => ({ _id: nextId(), ...buildCommissionRecord({ invoice: inv, referrer: agent, settings, now: NOW }).doc });

test("commission_totals: মিললে ok (expected = actual = 7200)", () => {
  const inv = invWithReferrer();
  const c = commissionFor(inv);
  const r = checkCommissions({ invoices: [inv], commissions: [c] });
  assert.equal(r.ok, true);
  assert.equal(r.expected, 7200);
  assert.equal(r.actual, 7200);
});

test("commission_totals: কমিশন রেকর্ড নেই / অঙ্ক বদলানো / রেফারার ভিন্ন", () => {
  const inv = invWithReferrer();
  assert.equal(checkCommissions({ invoices: [inv], commissions: [] }).details[0].message, "রেফারার আছে কিন্তু কমিশন রেকর্ড নেই");

  const tampered = { ...commissionFor(inv), grossAmount: 9999, amount: 9999 };
  const r = checkCommissions({ invoices: [inv], commissions: [tampered] });
  assert.equal(r.ok, false);
  assert.equal(r.details[0].expected, 7200);
  assert.equal(r.details[0].actual, 9999);
  assert.equal(r.diff, 2799);

  const wrongRef = { ...commissionFor(inv), referrerId: nextId() };
  assert.equal(checkCommissions({ invoices: [inv], commissions: [wrongRef] }).ok, false);
});

test("commission_totals: রুল পরে বদলালেও স্ন্যাপশটে মেলে; ইনভয়েসের আইটেম বদলালে ধরা পড়ে", () => {
  const inv = invWithReferrer();
  const c = commissionFor(inv);
  assert.equal(checkCommissions({ invoices: [inv], commissions: [c] }).ok, true);
  const altered = { ...inv, items: [{ ...inv.items[0], amount: 60000 }, inv.items[1]] };
  assert.equal(checkCommissions({ invoices: [altered], commissions: [c] }).ok, false);
});

test("commission_totals: বাতিল ইনভয়েস — void ঠিক; due থাকলে অমিল; paid + clawback ঠিক", () => {
  const inv = invWithReferrer({ status: "cancelled" });
  const base = commissionFor(invWithReferrer());
  const ok = checkCommissions({ invoices: [inv], commissions: [{ ...base, invoiceId: inv._id, status: "void" }] });
  assert.equal(ok.ok, true);
  const stillDue = checkCommissions({ invoices: [inv], commissions: [{ ...base, invoiceId: inv._id }] });
  assert.equal(stillDue.ok, false);
  assert.equal(stillDue.diff, 7200);
  const paidClaw = { ...base, invoiceId: inv._id, status: "paid", paidAmount: 7200, recoveries: [{ kind: "clawback", amount: 7200, status: "pending" }] };
  assert.equal(checkCommissions({ invoices: [inv], commissions: [paidClaw] }).ok, true);
  const paidNoClaw = { ...paidClaw, recoveries: [] };
  assert.equal(checkCommissions({ invoices: [inv], commissions: [paidNoClaw] }).ok, false);
});

test("commission_totals: সক্রিয় ইনভয়েসে void কমিশন অমিল (পূর্ণ রিফান্ড ছাড়া); আংশিক সমন্বয় ধরে হিসাব", () => {
  const inv = invWithReferrer();
  const c = commissionFor(inv);
  assert.equal(checkCommissions({ invoices: [inv], commissions: [{ ...c, status: "void" }] }).ok, false);
  const fullyRefunded = { ...c, status: "void", refunds: [{ paymentId: "p", amount: c.invoiceTotal }] };
  assert.equal(checkCommissions({ invoices: [inv], commissions: [fullyRefunded] }).ok, true);
  const adjusted = { ...c, adjustment: -3600, refunds: [{ paymentId: "p", amount: 36000 }] };
  assert.equal(checkCommissions({ invoices: [inv], commissions: [adjusted] }).ok, true);
});

test("commission_totals: মডিউল বন্ধ (enabled=false) → চেক বাদ, ok", () => {
  assert.equal(checkCommissions({ invoices: [invWithReferrer()], commissions: [], enabled: false }).ok, true);
});

test("commission_totals: রেফারারহীন ইনভয়েস উপেক্ষা", () => {
  assert.equal(checkCommissions({ invoices: [makeInvoice({ items: [item({ unitPrice: 100 })] })], commissions: [] }).ok, true);
});

// ---- ক্যাশ ক্লোজিং ----
test("cash_closing: মিললে ok; গণনা কম হলে অমিল", () => {
  const pays = [makePayment({ invoiceId: "i", amount: 70000, receivedBy: "u1" }), makePayment({ invoiceId: "j", type: "refund", amount: 5000, receivedBy: "u1" })];
  const ok = checkCashClosings({ closings: [{ date: "2026-12-05", counterId: "u1", status: "closed", expected: 65000, counted: 65000 }], payments: pays });
  assert.equal(ok.ok, true);
  assert.equal(ok.expected, 65000);
  const short = checkCashClosings({ closings: [{ date: "2026-12-05", counterId: "u1", status: "closed", expected: 65000, counted: 64000 }], payments: pays });
  assert.equal(short.ok, false);
  assert.equal(short.diff, -1000);
});

test("cash_closing: ক্লোজিংয়ের পরে নতুন পেমেন্ট এলে সংরক্ষিত expected বাসি → অমিল; reopened উপেক্ষা", () => {
  const closing = { date: "2026-12-05", counterId: "u1", status: "closed", expected: 65000, counted: 65000 };
  const later = [makePayment({ invoiceId: "i", amount: 70000, receivedBy: "u1" }), makePayment({ invoiceId: "k", amount: 1000, receivedBy: "u1" })];
  const r = checkCashClosings({ closings: [closing], payments: [...later, makePayment({ invoiceId: "j", type: "refund", amount: 5000, receivedBy: "u1" })] });
  assert.equal(r.ok, false);
  assert.ok(r.details.some((d) => d.message.includes("পেমেন্ট বদলেছে")));
  assert.equal(checkCashClosings({ closings: [{ ...closing, status: "reopened" }], payments: later }).ok, true);
  assert.equal(checkCashClosings({ closings: [], payments: later }).ok, true);
});

// ---- ডাক্তার ডিসকাউন্ট ----
test("doctor_discounts: ঠিক থাকলে ok; ডাক্তার ছাড়া ডিসকাউন্ট ও সূত্র-বিচ্যুতি অমিল", () => {
  const good = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "d1", discountDoctorName: "ডা. এক" });
  const r = checkDoctorDiscounts({ invoices: [good] });
  assert.equal(r.ok, true);
  assert.equal(r.expected, 1000);
  assert.equal(r.actual, 1000);

  const noDoc = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "" });
  assert.equal(checkDoctorDiscounts({ invoices: [noDoc] }).ok, false);

  const drift = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "d1" });
  drift.discount.amount = 900;
  const d = checkDoctorDiscounts({ invoices: [drift] });
  assert.equal(d.ok, false);
  assert.equal(d.details[0].expected, 1000);
  assert.equal(d.details[0].actual, 900);
});

// ---- পেআউট ----
test("commission_payouts: পেআউট = Σ paidAmount − recovery; স্ট্যাটাস ও payoutId মিলতে হবে", () => {
  const payout = { _id: "po1", amount: 6500, commissionIds: ["a", "b"], recoveries: [{ amount: 1000 }] };
  const cs = [
    { _id: "a", invoiceNo: "A", status: "paid", payoutId: "po1", paidAmount: 5000 },
    { _id: "b", invoiceNo: "B", status: "paid", payoutId: "po1", paidAmount: 2500 },
  ];
  assert.equal(checkPayouts({ payouts: [payout], commissions: cs }).ok, true);
  assert.equal(checkPayouts({ payouts: [{ ...payout, amount: 7500 }], commissions: cs }).ok, false);
  assert.equal(checkPayouts({ payouts: [payout], commissions: [{ ...cs[0], status: "due" }, cs[1]] }).ok, false);
  assert.equal(checkPayouts({ payouts: [payout], commissions: [{ ...cs[0], payoutId: "other" }, cs[1]] }).ok, false);
  assert.equal(checkPayouts({ payouts: [payout], commissions: [cs[0]] }).ok, false); // একটা কমিশন নেই
});

// ---- সমন্বিত ----
test("runChecks: সব ঠিক → ok, পাঁচটা চেক; কোনো অমিলে mismatch + signature", () => {
  const inv = makeInvoice({ items: [item({ unitPrice: 10000 })], paid: 10000 });
  const input = { invoices: [inv], payments: [makePayment({ invoiceId: inv._id, amount: 10000 })], commissions: [], closings: [], payouts: [], settings: {} };
  const good = runChecks(input);
  assert.equal(good.status, "ok");
  assert.deepEqual(good.checks.map((c) => c.name), ["invoice_balance", "commission_totals", "cash_closing", "doctor_discounts", "commission_payouts"]);
  assert.equal(good.signature, "");
  assert.ok(good.checks.every((c) => c.label && typeof c.diff === "number"));

  const bad = runChecks({ ...input, payments: [] });
  assert.equal(bad.status, "mismatch");
  assert.ok(bad.signature.startsWith("invoice_balance:"));
  assert.equal(mismatchSignature(bad.checks), bad.signature);
});

test("details সর্বোচ্চ ৫০টি, count মোট অমিল", () => {
  const invs = Array.from({ length: 80 }, () => makeInvoice({ items: [item({ unitPrice: 100 })], paid: 5 }));
  const r = checkInvoiceBalances({ invoices: invs, payments: [] });
  assert.equal(r.details.length, 50);
  assert.ok(r.count >= 80);
});

test("nextReconciliationState: ঠিক হলে পরিষ্কার; একই অমিলে কারণ থাকলে resolved; অমিল বদলালে কারণ বাতিল", () => {
  const mismatch = { status: "mismatch", signature: "invoice_balance:100:1" };
  assert.deepEqual(nextReconciliationState({ status: "ok", signature: "" }, { status: "resolved", reason: "x", signature: "s" }), { status: "ok", reason: "", reasonBy: "", reasonAt: null, signature: "" });
  assert.equal(nextReconciliationState(mismatch, null).status, "mismatch");
  const prev = { status: "resolved", signature: "invoice_balance:100:1", reason: "ভুল এন্ট্রি, ঠিক করা হবে", reasonBy: "অ্যাডমিন", reasonAt: NOW };
  const same = nextReconciliationState(mismatch, prev);
  assert.equal(same.status, "resolved");
  assert.equal(same.reason, prev.reason);
  const changed = nextReconciliationState({ status: "mismatch", signature: "invoice_balance:200:1" }, prev);
  assert.equal(changed.status, "mismatch");
  assert.equal(changed.reason, "");
});

test("validateReason: কমপক্ষে ৫ অক্ষর, ছাঁটা, সর্বোচ্চ ৫০০", () => {
  assert.equal(MIN_REASON_LENGTH, 5);
  assert.equal(validateReason("   ").ok, false);
  assert.equal(validateReason("abcd").ok, false);
  assert.deepEqual(validateReason("  ঠিক আছে  "), { ok: true, reason: "ঠিক আছে" });
  assert.equal(validateReason("x".repeat(900)).reason.length, 500);
  assert.equal(validateReason(null).ok, false);
});

test("runChecks: দিনের ক্ষেত্র আলাদা — ডিসকাউন্ট শুধু ওই দিনের ইনভয়েসে, ক্যাশ শুধু ওই দিনের পেমেন্টে", () => {
  const today = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "d1", paid: 9000 });
  const old = makeInvoice({ items: [item({ unitPrice: 10000 })], discountPercent: 10, discountDoctorId: "", paid: 9000 });
  const dayPay = makePayment({ invoiceId: today._id, amount: 9000, receivedBy: "u1" });
  const oldPay = makePayment({ invoiceId: old._id, amount: 9000, receivedBy: "u1", date: "2026-12-01" });
  const r = runChecks({
    invoices: [today, old], payments: [dayPay, oldPay], dayPayments: [dayPay], discountInvoices: [today],
    closings: [{ date: "2026-12-05", counterId: "u1", status: "closed", expected: 9000, counted: 9000 }],
    commissions: [], payouts: [], settings: {},
  });
  assert.equal(r.status, "ok"); // পুরনো ইনভয়েসের অনির্ধারিত ডিসকাউন্ট আজকের চেকে আসে না
  const r2 = runChecks({ invoices: [today, old], payments: [dayPay, oldPay], dayPayments: [dayPay, oldPay], discountInvoices: [today, old], closings: [], commissions: [], payouts: [] });
  assert.equal(r2.checks.find((c) => c.name === "doctor_discounts").ok, false);
});
