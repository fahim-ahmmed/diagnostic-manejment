import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCsv, classifyVisits, dhakaDateOf, dhakaDayStart, dhakaRangeBounds, enumerateDates, fillDaily, netAmount, resolveRange, sumField, topN,
} from "../../src/lib/analytics/bucket.js";
import { REPORTS, REPORT_KEYS } from "../../src/lib/analytics/reports.js";

test("ঢাকার দিনের শুরু = আগের দিন ১৮:০০ UTC", () => {
  assert.equal(dhakaDayStart("2026-12-06").toISOString(), "2026-12-05T18:00:00.000Z");
  assert.equal(dhakaDayStart("2026-01-01").toISOString(), "2025-12-31T18:00:00.000Z");
});

test("dhakaRangeBounds: শেষ প্রান্ত বাদ (exclusive), একদিন = ঠিক ২৪ ঘণ্টা", () => {
  const one = dhakaRangeBounds("2026-12-06", "2026-12-06");
  assert.equal(one.end - one.start, 24 * 3600 * 1000);
  const range = dhakaRangeBounds("2026-12-01", "2026-12-31");
  assert.equal(range.start.toISOString(), "2026-11-30T18:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-31T18:00:00.000Z");
});

test("রাত ১১:৫৯ ও ১২:০০ (ঢাকা) সঠিক দিনে পড়ে", () => {
  // 2026-12-06 23:59:59 +06 = 17:59:59Z; 2026-12-07 00:00:00 +06 = 18:00:00Z
  const late = new Date("2026-12-06T17:59:59Z");
  const next = new Date("2026-12-06T18:00:00Z");
  assert.equal(dhakaDateOf(late), "2026-12-06");
  assert.equal(dhakaDateOf(next), "2026-12-07");
  const { start, end } = dhakaRangeBounds("2026-12-06", "2026-12-06");
  assert.ok(late >= start && late < end);
  assert.ok(!(next >= start && next < end));
  // UTC তারিখ আর ঢাকার তারিখ আলাদা হতে পারে
  assert.equal(new Date("2026-12-06T20:00:00Z").toISOString().slice(0, 10), "2026-12-06");
  assert.equal(dhakaDateOf("2026-12-06T20:00:00Z"), "2026-12-07");
});

test("resolveRange: ডিফল্ট শেষ ৩০ দিন (আজসহ), ঢাকার আজ", () => {
  const r = resolveRange("", "", new Date("2026-12-06T10:00:00Z"));
  assert.deepEqual([r.ok, r.from, r.to, r.days], [true, "2026-11-07", "2026-12-06", 30]);
  // UTC তে এখনো ৬ ডিসেম্বর কিন্তু ঢাকায় ৭
  const late = resolveRange("", "", new Date("2026-12-06T19:00:00Z"));
  assert.equal(late.to, "2026-12-07");
});

test("resolveRange: একপ্রান্ত দিলে অন্যটা ডিফল্ট; অবৈধ ইনপুট বাতিল", () => {
  assert.equal(resolveRange("2026-12-01", "", new Date("2026-12-06T10:00:00Z")).to, "2026-12-06");
  assert.equal(resolveRange("", "2026-12-31").from, "2026-12-02");
  assert.equal(resolveRange("2026-02-30", "2026-03-01").ok, false);
  assert.equal(resolveRange("2026-12-10", "2026-12-01").ok, false);
  assert.equal(resolveRange("abc", "2026-12-01").ok, false);
  assert.equal(resolveRange("2025-01-01", "2026-12-31").ok, false); // ৩৬৬ দিনের বেশি
  assert.equal(resolveRange("2026-01-01", "2026-12-31").ok, true);
});

test("enumerateDates: মাস/বছর পেরোয়, দুই প্রান্তসহ", () => {
  assert.deepEqual(enumerateDates("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.deepEqual(enumerateDates("2026-12-06", "2026-12-06"), ["2026-12-06"]);
});

test("fillDaily: ফাঁকা দিন শূন্য, একই তারিখ যোগ, রেঞ্জের বাইরের তারিখ বাদ", () => {
  const rows = [
    { date: "2026-12-02", income: 100 },
    { date: "2026-12-02", income: 50 },
    { date: "2026-12-04", income: -20 },
    { date: "2026-11-01", income: 999 },
  ];
  assert.deepEqual(fillDaily(rows, "2026-12-01", "2026-12-04", ["income"]), [
    { date: "2026-12-01", income: 0 },
    { date: "2026-12-02", income: 150 },
    { date: "2026-12-03", income: 0 },
    { date: "2026-12-04", income: -20 },
  ]);
  assert.equal(fillDaily([], "2026-12-01", "2026-12-02", ["a", "b"])[1].b, 0);
});

test("netAmount: রিফান্ড ঋণাত্মক, পয়সা পূর্ণসংখ্যা", () => {
  assert.equal(netAmount("payment", 45000), 45000);
  assert.equal(netAmount("refund", 45000), -45000);
  assert.equal(netAmount("payment", "1200"), 1200);
  assert.equal(netAmount("payment", undefined), 0);
  assert.equal(netAmount("refund", 100.9), -100);
});

test("topN: সমান হলে নামের ক্রমে, 'অন্যান্য' এ বাকিদের যোগফল", () => {
  const rows = [
    { name: "CBC", count: 10, revenue: 100 },
    { name: "ECG", count: 10, revenue: 50 },
    { name: "TSH", count: 3, revenue: 30 },
    { name: "USG", count: 2, revenue: 20 },
    { name: "XR", count: 1, revenue: 10 },
  ];
  assert.deepEqual(topN(rows, 2).map((r) => r.name), ["CBC", "ECG"]);
  const withOthers = topN(rows, 2, { othersLabel: "অন্যান্য" });
  assert.equal(withOthers.length, 3);
  assert.deepEqual(withOthers[2], { name: "অন্যান্য", count: 6, revenue: 60 });
  assert.equal(topN(rows, 10, { othersLabel: "অন্যান্য" }).length, 5);
  assert.deepEqual(topN(undefined, 3), []);
  // মূল অ্যারে বদলায় না
  assert.equal(rows[0].name, "CBC");
});

test("classifyVisits: নিবন্ধনের দিনের ভিজিট = নতুন, পরের = পুরনো, ডুপ্লিকেট একবার", () => {
  const created = { p1: "2026-12-05", p2: "2026-12-06" };
  const visits = [
    { date: "2026-12-06", patientId: "p1" }, // পুরনো
    { date: "2026-12-06", patientId: "p2" }, // নতুন
    { date: "2026-12-06", patientId: "p2" }, // একই দিন ডুপ্লিকেট
    { date: "2026-12-07", patientId: "p2" }, // পরের দিন => পুরনো
    { date: "2026-12-07", patientId: "p3" }, // অজানা => পুরনো
  ];
  assert.deepEqual(classifyVisits(visits, created, "2026-12-05", "2026-12-07"), [
    { date: "2026-12-05", new: 0, returning: 0 },
    { date: "2026-12-06", new: 1, returning: 1 },
    { date: "2026-12-07", new: 0, returning: 2 },
  ]);
});

test("sumField", () => {
  assert.equal(sumField([{ a: 1 }, { a: 2 }, {}], "a"), 3);
  assert.equal(sumField(undefined, "a"), 0);
});

test("CSV: BOM, বাংলা হেডার, ফর্মুলা ইনজেকশন ঠেকানো, কমা/কোটেশন", () => {
  const csv = buildCsv(["নাম", "মান"], [["=SUM(A1)", 5], ['আ,ই "ঈ"', 1]]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const body = csv.slice(1).split("\r\n");
  assert.equal(body[0], "নাম,মান");
  assert.equal(body[1], "'=SUM(A1),5");
  assert.equal(body[2], '"আ,ই ""ঈ""",1');
});

test("রিপোর্ট সংজ্ঞা: টাকা পয়সা থেকে (গোল্ডেন মান), প্রতিটা রিপোর্টের কলাম সংখ্যা মেলে", () => {
  const report = {
    dailyIncome: [{ date: "2026-12-06", income: 123456 }, { date: "2026-12-07", income: -5000 }],
    methods: [{ method: "bkash", total: 100050, count: 3 }, { method: "mystery", total: 0, count: 0 }],
    topTests: [{ code: "CBC", name: "CBC", count: 4, revenue: 120000 }],
    doctors: [{ doctorId: "d1", name: "ডা. ফারহানা", patients: 5, appointments: 6, income: 250000 }],
    newVsReturning: [{ date: "2026-12-06", new: 2, returning: 3 }],
  };
  assert.deepEqual(REPORTS.daily.rows(report), [["2026-12-06", "1234.56"], ["2026-12-07", "-50"]]);
  assert.deepEqual(REPORTS.methods.rows(report)[0], ["bKash", "1000.50", 3]);
  assert.equal(REPORTS.methods.rows(report)[1][0], "mystery");
  assert.deepEqual(REPORTS.tests.rows(report)[0], ["CBC", "CBC", 4, "1200"]);
  assert.deepEqual(REPORTS.doctors.rows(report)[0], ["ডা. ফারহানা", 5, 6, "2500"]);
  assert.deepEqual(REPORTS.newreturning.rows(report)[0], ["2026-12-06", 2, 3]);
  for (const k of REPORT_KEYS) {
    for (const row of REPORTS[k].rows(report)) assert.equal(row.length, REPORTS[k].header.length, k);
  }
});
