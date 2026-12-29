import test from "node:test";
import assert from "node:assert/strict";
import {
  billingSettingsSchema, cancelSchema, invoiceCreateSchema, paymentSchema, refundSchema, reportQuerySchema,
} from "../../src/lib/validators/billing.js";

const ID = "64b000000000000000000001";
const base = { patientId: ID, items: [{ type: "test", refId: ID }] };

test("ইনভয়েস তৈরি: ন্যূনতম বৈধ ইনপুট ও ঐচ্ছিক ফাঁকা আইডি অনুপস্থিত ধরা হয়", () => {
  const r = invoiceCreateSchema.parse({ ...base, appointmentId: "", referrerId: null, discountDoctorId: "" });
  assert.equal(r.appointmentId, undefined);
  assert.equal(r.referrerId, undefined);
  assert.equal(r.discountDoctorId, undefined);
});

test("ইনভয়েস তৈরি: অবৈধ ইনপুট প্রত্যাখ্যান", () => {
  const bad = [
    { ...base, patientId: "x" },
    { ...base, items: [] },
    { ...base, items: [{ type: "weird", refId: ID }] },
    { ...base, items: [{ type: "test", refId: "nope" }] },
    { ...base, discountPercent: 101 },
    { ...base, discountPercent: 1.234 },
    { ...base, payments: [{ amount: 0, method: "cash" }] },
    { ...base, payments: [{ amount: 10.5, method: "cash" }] },
    { ...base, payments: [{ amount: 10, method: "cheque" }] },
    { ...base, idempotencyKey: "short" },
  ];
  for (const b of bad) assert.equal(invoiceCreateSchema.safeParse(b).success, false, JSON.stringify(b));
  assert.equal(invoiceCreateSchema.safeParse({ ...base, discountPercent: 12.5, payments: [{ amount: 100, method: "bkash", txnRef: "TX1" }], idempotencyKey: "abcd-1234-efgh" }).success, true);
});

test("ক্লায়েন্টের দেওয়া দাম/মোট ফিল্ড স্কিমায় নেই (বাদ পড়ে)", () => {
  const r = invoiceCreateSchema.parse({ ...base, total: 1, subtotal: 1, paid: 999 });
  assert.equal("total" in r, false);
  assert.equal("paid" in r, false);
});

test("পেমেন্ট, রিফান্ড, বাতিল", () => {
  assert.equal(paymentSchema.safeParse({ amount: 500, method: "cash" }).success, true);
  assert.equal(paymentSchema.safeParse({ amount: -5, method: "cash" }).success, false);
  assert.equal(refundSchema.safeParse({ amount: 500, method: "cash", reason: "ab" }).success, false);
  assert.equal(refundSchema.safeParse({ amount: 500, method: "cash", reason: "ভুল বিল" }).success, true);
  assert.equal(cancelSchema.safeParse({ reason: "" }).success, false);
  assert.equal(cancelSchema.safeParse({ reason: "রোগী আসেননি" }).success, true);
});

test("বিলিং সেটিংস: আংশিক বৈধ, অজানা কী/ভুল মান প্রত্যাখ্যান", () => {
  assert.equal(billingSettingsSchema.safeParse({}).success, true);
  assert.equal(billingSettingsSchema.safeParse({ maxDiscountPercent: 15, maxPercentByRole: { cashier: 3 }, approvalRoles: ["clinic_admin"], printCopies: ["office"], copyLayout: "separate-pages" }).success, true);
  for (const bad of [
    { maxDiscountPercent: 120 }, { maxPercentByRole: { hacker: 5 } }, { approvalRoles: ["root"] }, { printCopies: [] },
    { copyLayout: "x" }, { unknown: 1 },
  ]) assert.equal(billingSettingsSchema.safeParse(bad).success, false, JSON.stringify(bad));
});

test("রিপোর্ট কোয়েরি", () => {
  assert.equal(reportQuerySchema.safeParse({ from: "2026-12-01", to: "2026-12-06" }).success, true);
  assert.equal(reportQuerySchema.safeParse({ from: "2026-13-01", to: "2026-12-06" }).success, false);
  assert.equal(reportQuerySchema.safeParse({ from: null, to: null }).success, false);
});
