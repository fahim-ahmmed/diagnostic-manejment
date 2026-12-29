import test from "node:test";
import assert from "node:assert/strict";
import {
  BILLING_DEFAULTS, checkDiscountPolicy, checkPaymentShape, checkReason, planInitialPayments,
  planPayment, planRefund, resolveBillingSettings, roleDiscountLimit,
} from "../../src/lib/billing/policy.js";

const S = BILLING_DEFAULTS;
const DOC = "64b000000000000000000001";

test("ডিফল্ট সেটিংস চুক্তি অনুযায়ী", () => {
  assert.deepEqual(resolveBillingSettings({}), {
    requireDiscountDoctor: true,
    maxDiscountPercent: 20,
    maxPercentByRole: { receptionist: 5, cashier: 5, clinic_admin: 100 },
    approvalRoles: ["clinic_admin"],
    printCopies: ["customer", "office"],
    copyLayout: "two-on-one-page",
  });
});

test("resolveBillingSettings: ভুল মান ডিফল্টে ফেরে, ডিফল্ট বদলায় না", () => {
  const before = JSON.stringify(BILLING_DEFAULTS);
  const r = resolveBillingSettings({
    maxDiscountPercent: "abc", printCopies: ["bogus"], copyLayout: "weird", requireDiscountDoctor: "yes",
  });
  assert.equal(r.maxDiscountPercent, 20);
  assert.deepEqual(r.printCopies, ["customer", "office"]);
  assert.equal(r.copyLayout, "two-on-one-page");
  assert.equal(r.requireDiscountDoctor, true);
  r.maxPercentByRole.cashier = 99;
  assert.equal(JSON.stringify(BILLING_DEFAULTS), before);
});

test("resolveBillingSettings: রোল-সীমা সম্পূর্ণ বদলায়, কপির ক্রম স্থির", () => {
  const r = resolveBillingSettings({ maxPercentByRole: { cashier: 2 }, printCopies: ["office", "customer"], approvalRoles: ["accountant", "accountant"] });
  assert.deepEqual(r.maxPercentByRole, { cashier: 2 });
  assert.deepEqual(r.printCopies, ["customer", "office"]);
  assert.deepEqual(r.approvalRoles, ["accountant"]);
  assert.equal(resolveBillingSettings({ printCopies: ["office"] }).printCopies.join(), "office");
});

test("roleDiscountLimit = min(সর্বোচ্চ %, রোল সীমা); তালিকার বাইরে ০", () => {
  assert.equal(roleDiscountLimit(S, "receptionist"), 5);
  assert.equal(roleDiscountLimit(S, "clinic_admin"), 20);
  assert.equal(roleDiscountLimit(S, "nurse"), 0);
});

test("ডিসকাউন্ট নীতি: ০% সবসময় ঠিক (ডাক্তার ছাড়াই)", () => {
  assert.deepEqual(checkDiscountPolicy({ percent: 0, role: "nurse", canDiscount: false, settings: S }), { ok: true, percent: 0, needsApproval: false });
  assert.equal(checkDiscountPolicy({ role: "cashier", settings: S }).ok, true);
});

test("ডিসকাউন্ট নীতি: ডাক্তার বাধ্যতামূলক (>০%)", () => {
  const r = checkDiscountPolicy({ percent: 3, role: "cashier", settings: S });
  assert.equal(r.ok, false);
  assert.equal(r.code, "discount_doctor_required");
  assert.equal(checkDiscountPolicy({ percent: 3, role: "cashier", discountDoctorId: DOC, settings: S }).ok, true);
  // সেটিংস বন্ধ থাকলে লাগে না
  assert.equal(checkDiscountPolicy({ percent: 3, role: "cashier", settings: { ...S, requireDiscountDoctor: false } }).ok, true);
});

test("ডিসকাউন্ট নীতি: রোল সীমা", () => {
  const ok = checkDiscountPolicy({ percent: 5, role: "receptionist", discountDoctorId: DOC, settings: S });
  assert.deepEqual(ok, { ok: true, percent: 5, needsApproval: false });
  const over = checkDiscountPolicy({ percent: 5.01, role: "receptionist", discountDoctorId: DOC, settings: S });
  assert.equal(over.ok, false);
  assert.equal(over.code, "discount_over_limit");
  assert.match(over.message, /৫%/); // বাংলা সংখ্যায় সীমা জানায়
});

test("ডিসকাউন্ট নীতি: সীমার ওপরে শুধু approvalRoles, approvedBy রেকর্ডের সংকেত", () => {
  const admin = checkDiscountPolicy({ percent: 30, role: "clinic_admin", discountDoctorId: DOC, settings: S });
  assert.deepEqual(admin, { ok: true, percent: 30, needsApproval: true });
  const admin20 = checkDiscountPolicy({ percent: 20, role: "clinic_admin", discountDoctorId: DOC, settings: S });
  assert.equal(admin20.needsApproval, false); // সীমার মধ্যে, অনুমোদন লাগে না
  assert.equal(checkDiscountPolicy({ percent: 30, role: "cashier", discountDoctorId: DOC, settings: S }).ok, false);
  assert.equal(checkDiscountPolicy({ percent: 101, role: "clinic_admin", discountDoctorId: DOC, settings: S }).code, "invalid_percent");
});

test("ডিসকাউন্ট নীতি: অনুমতি না থাকলে বাতিল; অবৈধ শতাংশ", () => {
  assert.equal(checkDiscountPolicy({ percent: 1, role: "cashier", canDiscount: false, discountDoctorId: DOC, settings: S }).code, "discount_not_allowed");
  for (const bad of [-1, 100.5, 1.234, NaN, "5"]) {
    assert.equal(checkDiscountPolicy({ percent: bad, role: "clinic_admin", settings: S }).code, "invalid_percent", String(bad));
  }
});

test("ডিসকাউন্ট নীতি: বার্তা বাংলায়", () => {
  const msgs = [
    checkDiscountPolicy({ percent: 3, role: "cashier", settings: S }).message,
    checkDiscountPolicy({ percent: 50, role: "cashier", discountDoctorId: DOC, settings: S }).message,
    checkDiscountPolicy({ percent: 200, role: "cashier", settings: S }).message,
  ];
  for (const m of msgs) assert.match(m, /[\u0980-\u09FF]/);
});

test("planPayment: অতিরিক্ত নেওয়া আটকায়", () => {
  assert.deepEqual(planPayment({ total: 10000, paid: 4000, amount: 6000 }), { ok: true, newPaid: 10000, newDue: 0 });
  const over = planPayment({ total: 10000, paid: 4000, amount: 6001 });
  assert.equal(over.ok, false);
  assert.equal(over.code, "overpayment");
  assert.equal(planPayment({ total: 10000, paid: 10000, amount: 1 }).ok, false);
  assert.equal(planPayment({ total: 0, paid: 0, amount: 1 }).ok, false);
  for (const bad of [0, -5, 1.5, NaN, "100"]) assert.equal(planPayment({ total: 10000, paid: 0, amount: bad }).code, "invalid_amount");
});

test("planRefund: জমার বেশি ফেরত নয়", () => {
  assert.deepEqual(planRefund({ total: 10000, paid: 10000, amount: 2500 }), { ok: true, newPaid: 7500, newDue: 2500 });
  assert.equal(planRefund({ total: 10000, paid: 3000, amount: 3001 }).code, "refund_exceeds_paid");
  assert.equal(planRefund({ total: 10000, paid: 0, amount: 1 }).ok, false);
});

test("planInitialPayments: যোগফল মোটের বেশি নয়", () => {
  assert.deepEqual(planInitialPayments({ total: 10000, lines: [{ amount: 6000, method: "cash" }, { amount: 4000, method: "bkash" }] }), { ok: true, paid: 10000, due: 0 });
  assert.deepEqual(planInitialPayments({ total: 10000, lines: [] }), { ok: true, paid: 0, due: 10000 });
  assert.equal(planInitialPayments({ total: 10000, lines: [{ amount: 6000, method: "cash" }, { amount: 4001, method: "card" }] }).code, "overpayment");
  assert.equal(planInitialPayments({ total: 10000, lines: [{ amount: 100, method: "cheque" }] }).code, "invalid_method");
});

test("checkPaymentShape / checkReason", () => {
  assert.equal(checkPaymentShape({ amount: 100, method: "nagad" }).ok, true);
  assert.equal(checkPaymentShape({ amount: 0, method: "cash" }).code, "invalid_amount");
  assert.equal(checkReason("  ").ok, false);
  assert.equal(checkReason("ab").ok, false);
  assert.deepEqual(checkReason("  ভুল রোগী  "), { ok: true, reason: "ভুল রোগী" });
  assert.equal(checkReason("x".repeat(301)).code, "reason_too_long");
});
