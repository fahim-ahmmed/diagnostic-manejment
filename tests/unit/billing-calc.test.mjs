import test from "node:test";
import assert from "node:assert/strict";
import { calcInvoice, calcDue, isValidPercent, normalizePercent, summarizePayments } from "../../src/lib/billing/calc.js";

const calc = (prices, d = 0, t = 0) =>
  calcInvoice({ items: prices.map((unitPrice) => ({ unitPrice })), discountPercent: d, taxPercent: t });

// গোল্ডেন মান BigInt দিয়ে স্বাধীনভাবে হিসাব করা (percentOf এ নির্ভর না করে)
const GOLDEN = [
  ["০% ডিসকাউন্ট", [45000], 0, 0, { subtotal: 45000, discountAmount: 0, taxable: 45000, taxAmount: 0, total: 45000 }],
  ["১০০% ডিসকাউন্ট", [45000], 100, 0, { subtotal: 45000, discountAmount: 45000, taxable: 0, taxAmount: 0, total: 0 }],
  ["বিজোড় অঙ্ক ৫%", [12345], 5, 0, { subtotal: 12345, discountAmount: 617, taxable: 11728, taxAmount: 0, total: 11728 }],
  ["ডিসকাউন্টের পরে ভ্যাট", [100000], 10, 5, { subtotal: 100000, discountAmount: 10000, taxable: 90000, taxAmount: 4500, total: 94500 }],
  ["half-up: ৫০০.৫ → ৫০১", [10010], 5, 0, { subtotal: 10010, discountAmount: 501, taxable: 9509, taxAmount: 0, total: 9509 }],
  ["৩৩.৩৩%", [10000], 33.33, 0, { subtotal: 10000, discountAmount: 3333, taxable: 6667, taxAmount: 0, total: 6667 }],
  ["১২.৫% এ ১২৫০.১২৫ → ১২৫০", [10001], 12.5, 0, { subtotal: 10001, discountAmount: 1250, taxable: 8751, taxAmount: 0, total: 8751 }],
  ["১ পয়সার ৫০% → ১", [1], 50, 0, { subtotal: 1, discountAmount: 1, taxable: 0, taxAmount: 0, total: 0 }],
  ["ভ্যাট ৭.৫% এ ৭৪৯.৯২৫ → ৭৫০", [9999], 0, 7.5, { subtotal: 9999, discountAmount: 0, taxable: 9999, taxAmount: 750, total: 10749 }],
  ["অনেক আইটেম (৩৭×২৯৯৯)", Array(37).fill(2999), 7.5, 15, { subtotal: 110963, discountAmount: 8322, taxable: 102641, taxAmount: 15396, total: 118037 }],
  ["ভিজিট+টেস্ট+প্যাকেজ", [80000, 45000, 150000], 10, 0, { subtotal: 275000, discountAmount: 27500, taxable: 247500, taxAmount: 0, total: 247500 }],
];

for (const [name, prices, d, t, want] of GOLDEN) {
  test(`calcInvoice গোল্ডেন: ${name}`, () => {
    const r = calc(prices, d, t);
    for (const [k, v] of Object.entries(want)) assert.equal(r[k], v, k);
    assert.equal(r.total, r.taxable + r.taxAmount);
    for (const k of ["subtotal", "discountAmount", "taxable", "taxAmount", "total"]) assert.ok(Number.isInteger(r[k]), `${k} পূর্ণসংখ্যা (পয়সা)`);
  });
}

test("calcInvoice: qty গুণ হয়, লাইনে amount বসে", () => {
  const r = calcInvoice({ items: [{ unitPrice: 2500, qty: 3 }, { unitPrice: 100 }] });
  assert.deepEqual(r.lines.map((l) => l.amount), [7500, 100]);
  assert.equal(r.subtotal, 7600);
});

test("calcInvoice: খালি আইটেম হলে সব ০", () => {
  assert.equal(calcInvoice({ items: [] }).total, 0);
  assert.equal(calcInvoice().total, 0);
});

test("calcInvoice: অবৈধ ইনপুট ছোঁড়ে", () => {
  assert.throws(() => calc([-1]), RangeError);
  assert.throws(() => calc([10.5]), RangeError);
  assert.throws(() => calcInvoice({ items: [{ unitPrice: 100, qty: 0 }] }), RangeError);
  assert.throws(() => calcInvoice({ items: [{ unitPrice: 100, qty: 1.5 }] }), RangeError);
  assert.throws(() => calc([100], 101), RangeError);
  assert.throws(() => calc([100], -1), RangeError);
  assert.throws(() => calc([100], 12.345), RangeError);
  assert.throws(() => calc([100], 0, 150), RangeError);
  assert.throws(() => calc([200_000_000_000]), RangeError); // উপরসীমা
});

test("শতাংশ যাচাই", () => {
  for (const ok of [0, 5, 12.5, 33.33, 100, 0.01]) assert.equal(isValidPercent(ok), true, String(ok));
  for (const bad of [-0.01, 100.01, 1.005, NaN, Infinity, "5", null]) assert.equal(isValidPercent(bad), false, String(bad));
  assert.equal(normalizePercent("7.5"), 7.5);
  assert.equal(normalizePercent(""), 0);
  assert.equal(normalizePercent(undefined), 0);
});

test("summarizePayments: paid = পেমেন্ট − রিফান্ড", () => {
  const s = summarizePayments([
    { type: "payment", amount: 50000 },
    { type: "payment", amount: 25000 },
    { type: "refund", amount: 10000 },
  ]);
  assert.deepEqual(s, { received: 75000, refunded: 10000, paid: 65000 });
  assert.deepEqual(summarizePayments([]), { received: 0, refunded: 0, paid: 0 });
});

test("calcDue: কখনো ঋণাত্মক নয়", () => {
  assert.equal(calcDue(1000, 400), 600);
  assert.equal(calcDue(1000, 1000), 0);
  assert.equal(calcDue(1000, 1200), 0);
});
