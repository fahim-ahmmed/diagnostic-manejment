import test from "node:test";
import assert from "node:assert/strict";
import { takaToPaisa, paisaToTakaString, formatBDT, toBnDigits } from "../../src/lib/money.js";

test("takaToPaisa: সাধারণ মান", () => {
  assert.equal(takaToPaisa("450"), 45000);
  assert.equal(takaToPaisa(450), 45000);
  assert.equal(takaToPaisa("450.5"), 45050);
  assert.equal(takaToPaisa("450.05"), 45005);
  assert.equal(takaToPaisa("0"), 0);
});

test("takaToPaisa: বাংলা সংখ্যা, কমা, ৳", () => {
  assert.equal(takaToPaisa("১,২৫০"), 125000);
  assert.equal(takaToPaisa("৳ ৪৫০.৫০"), 45050);
});

test("takaToPaisa: float ভুল নেই (0.1+0.2 ধরনের)", () => {
  assert.equal(takaToPaisa("0.29"), 29);
  assert.equal(takaToPaisa("1.15"), 115);
  assert.equal(takaToPaisa("19.99"), 1999);
});

test("takaToPaisa: অবৈধ মান null", () => {
  for (const bad of ["", "abc", "-5", "12.345", "1e3", null, undefined, "1.2.3"]) {
    assert.equal(takaToPaisa(bad), null, String(bad));
  }
});

test("paisaToTakaString", () => {
  assert.equal(paisaToTakaString(45000), "450");
  assert.equal(paisaToTakaString(45050), "450.50");
  assert.equal(paisaToTakaString(5), "0.05");
  assert.equal(paisaToTakaString(0), "0");
});

test("formatBDT: বাংলা সংখ্যা ও লাখ-গ্রুপিং", () => {
  assert.equal(formatBDT(0), "৳ ০");
  assert.equal(formatBDT(45000), "৳ ৪৫০");
  assert.equal(formatBDT(125000), "৳ ১,২৫০");
  assert.equal(formatBDT(12500000), "৳ ১,২৫,০০০");
  assert.equal(formatBDT(45050), "৳ ৪৫০.৫০");
  assert.equal(formatBDT(-45000), "-৳ ৪৫০");
});

test("toBnDigits", () => {
  assert.equal(toBnDigits("2026-12"), "২০২৬-১২");
});

test("roundtrip", () => {
  for (const p of [0, 1, 99, 100, 12345, 99999999]) {
    assert.equal(takaToPaisa(paisaToTakaString(p)), p);
  }
});

import { percentOf } from "../../src/lib/money.js";

test("percentOf: সাধারণ মান", () => {
  assert.equal(percentOf(45000, 5), 2250);
  assert.equal(percentOf(45000, 100), 45000);
  assert.equal(percentOf(45000, 0), 0);
  assert.equal(percentOf(0, 10), 0);
  assert.equal(percentOf(10000, 33.33), 3333);
});

test("percentOf: half-up রাউন্ডিং", () => {
  assert.equal(percentOf(100, 0.5), 1);      // ০.৫ → ১
  assert.equal(percentOf(10001, 12.5), 1250); // ১২৫০.১২৫ → ১২৫০
  assert.equal(percentOf(10005, 12.5), 1251); // ১২৫০.৬২৫ → ১২৫১
  assert.equal(percentOf(1, 49), 0);          // ০.৪৯ → ০
  assert.equal(percentOf(1, 50), 1);          // ০.৫ → ১
});

test("percentOf: অবৈধ ইনপুট ০, ঋণাত্মক অঙ্ক প্রতিসম", () => {
  assert.equal(percentOf(1000, -5), 0);
  assert.equal(percentOf(NaN, 5), 0);
  assert.equal(percentOf(1000, NaN), 0);
  assert.equal(percentOf(-45000, 5), -2250);
});

test("percentOf: ডিসকাউন্ট + ভ্যাট + মোট ফ্লো", () => {
  const subtotal = 123456;
  const discount = percentOf(subtotal, 7.5); // ৯২৫৯.২ → ৯২৫৯
  const taxable = subtotal - discount;
  const tax = percentOf(taxable, 5);
  assert.equal(discount, 9259);
  assert.equal(taxable, 114197);
  assert.equal(tax, 5710); // ৫৭০৯.৮৫ → ৫৭১০
});
