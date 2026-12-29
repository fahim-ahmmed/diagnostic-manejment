import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBedStayCharges,
  calcFinalBill,
  computeSegmentDays,
  dhakaDateDiffDays,
  timesOverlap,
} from "../../src/lib/inpatient/calc.js";

test("dhakaDateDiffDays: সাধারণ ও মাস/বছর পার", () => {
  assert.equal(dhakaDateDiffDays("2026-03-01", "2026-03-01"), 0);
  assert.equal(dhakaDateDiffDays("2026-03-01", "2026-03-04"), 3);
  assert.equal(dhakaDateDiffDays("2026-12-30", "2027-01-02"), 3);
  assert.equal(dhakaDateDiffDays("2026-03-05", "2026-03-01"), 0);
});

test("calendar_night: Asia/Dhaka মধ্যরাতের সীমা (UTC 17:59 = আগের দিন, UTC 18:00 = পরের দিন)", () => {
  // 2026-05-10 23:59 Dhaka = 2026-05-10T17:59:00Z
  // 2026-05-11 00:05 Dhaka = 2026-05-10T18:05:00Z -> ১ রাত পার হয়েছে
  assert.equal(
    computeSegmentDays("2026-05-10T17:59:00.000Z", "2026-05-10T18:05:00.000Z", { mode: "calendar_night" }),
    1
  );
  // একই ঢাকা দিনে (UTC 18:05 -> পরের দিন UTC 17:55 = একই ঢাকা তারিখ) -> ০ রাত
  assert.equal(
    computeSegmentDays("2026-05-10T18:05:00.000Z", "2026-05-11T17:55:00.000Z", { mode: "calendar_night" }),
    0
  );
});

test("per_24h: ২৪ ঘণ্টা ব্লক ও গ্রেস মিনিট", () => {
  // ২ ঘণ্টা -> ন্যূনতম ১ দিন
  assert.equal(
    computeSegmentDays("2026-05-10T04:00:00.000Z", "2026-05-10T06:00:00.000Z", { mode: "per_24h", graceMinutes: 0 }),
    1
  );
  // ঠিক ২৪ ঘণ্টা -> ১ দিন
  assert.equal(
    computeSegmentDays("2026-05-10T04:00:00.000Z", "2026-05-11T04:00:00.000Z", { mode: "per_24h", graceMinutes: 0 }),
    1
  );
  // ২৪ ঘণ্টা ৩০ মিনিট, গ্রেস ০ -> ২ দিন; গ্রেস ৬০ -> ১ দিন
  assert.equal(
    computeSegmentDays("2026-05-10T04:00:00.000Z", "2026-05-11T04:30:00.000Z", { mode: "per_24h", graceMinutes: 0 }),
    2
  );
  assert.equal(
    computeSegmentDays("2026-05-10T04:00:00.000Z", "2026-05-11T04:30:00.000Z", { mode: "per_24h", graceMinutes: 60 }),
    1
  );
  // ২৪ ঘণ্টা ৬১ মিনিট, গ্রেস ৬০ -> ২ দিন
  assert.equal(
    computeSegmentDays("2026-05-10T04:00:00.000Z", "2026-05-11T05:01:00.000Z", { mode: "per_24h", graceMinutes: 60 }),
    2
  );
});

test("buildBedStayCharges (calendar_night): একই দিনে ভর্তি-ডিসচার্জে ন্যূনতম ১ দিন", () => {
  const res = buildBedStayCharges({
    admittedAt: "2026-05-10T04:00:00.000Z",
    dischargedAt: "2026-05-10T10:00:00.000Z",
    currentBed: { bedId: "b1", bedLabel: "Ward-1 / 101", dailyCharge: 120000 },
    mode: "calendar_night",
  });
  assert.equal(res.totalDays, 1);
  assert.equal(res.totalBedCharge, 120000);
});

test("buildBedStayCharges (calendar_night): বেড ট্রান্সফার স্প্লিট (২ রাত জেনারেল + ৩ রাত কেবিন)", () => {
  const res = buildBedStayCharges({
    admittedAt: "2026-05-01T04:00:00.000Z", // May 1 Dhaka
    dischargedAt: "2026-05-06T06:00:00.000Z", // May 6 Dhaka
    currentBed: { bedId: "b2", bedLabel: "Cabin / C-2", dailyCharge: 300000 },
    transfers: [
      {
        fromBedId: "b1",
        fromBedLabel: "Ward / 101",
        fromDailyCharge: 100000,
        transferredAt: "2026-05-03T05:00:00.000Z", // May 3 Dhaka
      },
    ],
    mode: "calendar_night",
  });
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].days, 2);
  assert.equal(res.rows[0].amount, 200000);
  assert.equal(res.rows[1].days, 3);
  assert.equal(res.rows[1].amount, 900000);
  assert.equal(res.totalDays, 5);
  assert.equal(res.totalBedCharge, 1100000);
});

test("buildBedStayCharges (calendar_night): একই দিনে ট্রান্সফার হলে ডাবল-চার্জ হয় না", () => {
  const res = buildBedStayCharges({
    admittedAt: "2026-05-01T04:00:00.000Z", // May 1 10:00 Dhaka
    dischargedAt: "2026-05-02T05:00:00.000Z", // May 2 11:00 Dhaka
    currentBed: { bedId: "b2", bedLabel: "Cabin / C-1", dailyCharge: 250000 },
    transfers: [
      {
        fromBedId: "b1",
        fromBedLabel: "Ward / 101",
        fromDailyCharge: 100000,
        transferredAt: "2026-05-01T09:00:00.000Z", // May 1 15:00 Dhaka (একই দিন)
      },
    ],
    mode: "calendar_night",
  });
  assert.equal(res.rows[0].days, 0);
  assert.equal(res.rows[1].days, 1);
  assert.equal(res.totalBedCharge, 250000);
});

test("buildBedStayCharges (per_24h): একাধিক ট্রান্সফার স্প্লিট", () => {
  const res = buildBedStayCharges({
    admittedAt: "2026-05-01T00:00:00.000Z",
    dischargedAt: "2026-05-04T00:00:00.000Z",
    currentBed: { bedId: "b3", bedLabel: "Cabin / C-3", dailyCharge: 400000 },
    transfers: [
      { fromBedId: "b1", fromBedLabel: "ICU / 1", fromDailyCharge: 500000, transferredAt: "2026-05-02T00:00:00.000Z" },
      { fromBedId: "b2", fromBedLabel: "PostOp / 2", fromDailyCharge: 300000, transferredAt: "2026-05-03T00:00:00.000Z" },
    ],
    mode: "per_24h",
  });
  assert.deepEqual(
    res.rows.map((r) => [r.days, r.amount]),
    [
      [1, 500000],
      [1, 300000],
      [1, 400000],
    ]
  );
  assert.equal(res.totalBedCharge, 1200000);
});

test("calcFinalBill গোল্ডেন মান: percentOf (half-up), ডিসকাউন্টের পর ভ্যাট, বাকি", () => {
  // bed: 2*100000 = 200000, manual: 50000*2 + 33333 = 133333 -> subtotal = 333333
  // discount 10% of 333333 = 33333.3 -> 33333; taxable = 300000
  // tax 5% of 300000 = 15000; total = 315000
  // advances = 200000 -> due = 115000, refundDue = 0
  const bill = calcFinalBill({
    bedRows: [{ bedLabel: "Ward / 1", fromDate: "2026-05-01", toDate: "2026-05-03", days: 2, dailyCharge: 100000 }],
    charges: [
      { name: "ডাক্তার ভিজিট", amount: 50000, qty: 2 },
      { name: "ওষুধ", amount: 33333, qty: 1 },
    ],
    advances: [{ receiptNo: "ADV-1", amount: 200000, method: "cash" }],
    discountPercent: 10,
    taxPercent: 5,
  });
  assert.equal(bill.bedChargesTotal, 200000);
  assert.equal(bill.manualChargesTotal, 133333);
  assert.equal(bill.subtotal, 333333);
  assert.equal(bill.discountAmount, 33333);
  assert.equal(bill.taxAmount, 15000);
  assert.equal(bill.total, 315000);
  assert.equal(bill.advancesTotal, 200000);
  assert.equal(bill.due, 115000);
  assert.equal(bill.refundDue, 0);
  assert.equal(bill.invoiceItems.length, 3);
  assert.deepEqual(bill.invoicePayments, [{ amount: 200000, method: "cash", txnRef: "ADV-1" }]);
});

test("calcFinalBill: অগ্রিম মোট বিলের চেয়ে বেশি হলে refundDue ও invoicePayments total-এ সীমাবদ্ধ", () => {
  const bill = calcFinalBill({
    bedRows: [{ bedLabel: "Ward / 1", fromDate: "2026-05-01", toDate: "2026-05-02", days: 1, dailyCharge: 100000 }],
    charges: [],
    advances: [
      { receiptNo: "ADV-1", amount: 80000, method: "cash" },
      { receiptNo: "ADV-2", amount: 50000, method: "bkash", txnRef: "TX9" },
    ],
    discountPercent: 0,
    taxPercent: 0,
  });
  assert.equal(bill.total, 100000);
  assert.equal(bill.advancesTotal, 130000);
  assert.equal(bill.due, 0);
  assert.equal(bill.refundDue, 30000);
  // createInvoice এ পাস হওয়া payments এর যোগফল ঠিক 100000 (overpayment নয়)
  assert.deepEqual(bill.invoicePayments, [
    { amount: 80000, method: "cash", txnRef: "ADV-1" },
    { amount: 20000, method: "bkash", txnRef: "TX9" },
  ]);
});

test("timesOverlap: OT স্লট ওভারল্যাপ", () => {
  assert.equal(timesOverlap("10:00", "11:00", "10:30", "12:00"), true);
  assert.equal(timesOverlap("10:00", "11:00", "11:00", "12:00"), false);
  assert.equal(timesOverlap("09:00", "10:00", "10:30", "11:30"), false);
});
