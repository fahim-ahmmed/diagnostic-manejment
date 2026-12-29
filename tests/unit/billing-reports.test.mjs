import test from "node:test";
import assert from "node:assert/strict";
import { checkReportRange, dailyCollectionCsv, daysBetween, doctorDiscountCsv, doctorDiscountRows, pivotDailyCollection } from "../../src/lib/billing/reports.js";
import { toCSV } from "../../src/lib/csv.js";

test("দৈনিক কালেকশন: দিন × মাধ্যম, নিট = জমা − রিফান্ড", () => {
  const p = pivotDailyCollection([
    { date: "2026-12-02", method: "cash", received: 50000, refunded: 0 },
    { date: "2026-12-01", method: "cash", received: 100000, refunded: 20000 },
    { date: "2026-12-01", method: "bkash", received: 30000, refunded: 0 },
    { date: "2026-12-01", method: "weird", received: 999, refunded: 0 }, // অজানা মাধ্যম বাদ
  ]);
  assert.deepEqual(p.days.map((d) => d.date), ["2026-12-01", "2026-12-02"]);
  const d1 = p.days[0];
  assert.equal(d1.byMethod.cash.net, 80000);
  assert.equal(d1.byMethod.bkash.net, 30000);
  assert.deepEqual([d1.received, d1.refunded, d1.net], [130000, 20000, 110000]);
  assert.equal(p.totals.net, 160000);
  assert.equal(p.totals.byMethod.cash.net, 130000);
  assert.equal(p.totals.byMethod.card.net, 0);
});

test("দৈনিক কালেকশন: খালি", () => {
  const p = pivotDailyCollection([]);
  assert.equal(p.days.length, 0);
  assert.equal(p.totals.net, 0);
});

test("ডাক্তার ডিসকাউন্ট সারি: বেশি ডিসকাউন্ট আগে, গড় % দুই দশমিক", () => {
  const rows = doctorDiscountRows([
    { _id: "d1", doctorName: "ডাঃ ক", invoices: 3, totalDiscount: 5000, totalSubtotal: 50000, avgPercent: 10 },
    { _id: "d2", doctorName: "ডাঃ খ", invoices: 2, totalDiscount: 9000, totalSubtotal: 60000, avgPercent: 7.333333333 },
    { _id: null, doctorName: "", invoices: 1, totalDiscount: 100, totalSubtotal: 1000, avgPercent: 10 },
  ]);
  assert.deepEqual(rows.map((r) => r.doctorName), ["ডাঃ খ", "ডাঃ ক", "(ডাক্তার নির্দিষ্ট নয়)"]);
  assert.equal(rows[0].avgPercent, 7.33);
});

test("CSV: ডাক্তার ডিসকাউন্ট ও দৈনিক কালেকশন (টাকায়, দশমিক ঠিক)", () => {
  const csv = toCSV(doctorDiscountCsv([{ doctorName: "ডাঃ ক", invoices: 3, totalDiscount: 123450, avgPercent: 7.33 }]));
  const lines = csv.trim().split("\r\n");
  assert.equal(lines[0], "ডাক্তার,ইনভয়েস সংখ্যা,মোট ডিসকাউন্ট (টাকা),গড় ডিসকাউন্ট %");
  assert.equal(lines[1], "ডাঃ ক,3,1234.50,7.33");

  const piv = pivotDailyCollection([{ date: "2026-12-01", method: "cash", received: 150050, refunded: 50 }]);
  const rows = dailyCollectionCsv(piv);
  assert.equal(rows.length, 3); // হেডার + ১ দিন + মোট
  assert.equal(rows[1][0], "2026-12-01");
  assert.equal(rows[1][1], "1500"); // নগদ নিট ১৫০০.০০ → "1500"
  assert.equal(rows[2][0], "মোট");
});

test("রিপোর্টের তারিখ সীমা", () => {
  assert.equal(daysBetween("2026-12-01", "2026-12-06"), 5);
  assert.equal(checkReportRange("2026-12-01", "2026-12-06").ok, true);
  assert.equal(checkReportRange("2026-12-06", "2026-12-01").ok, false);
  assert.equal(checkReportRange("2026-02-30", "2026-03-01").ok, false);
  assert.equal(checkReportRange("2025-01-01", "2026-01-01").ok, true); // ৩৬৫ দিন
  assert.equal(checkReportRange("2024-01-01", "2026-01-01").ok, false);
});
