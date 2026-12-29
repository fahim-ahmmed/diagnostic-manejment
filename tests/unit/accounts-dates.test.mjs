import test from "node:test";
import assert from "node:assert/strict";
import {
  dhakaDateOf, dhakaDayBounds, dhakaRangeBounds, monthRange, isValidMonth, bucketOf, enumerateDates, normalizeRange,
} from "../../src/lib/accounts/dates.js";

test("ঢাকার মধ্যরাত: UTC 17:59:59.999 = আগের দিন, UTC 18:00 = নতুন দিন", () => {
  assert.equal(dhakaDateOf(new Date("2026-12-04T17:59:59.999Z")), "2026-12-04");
  assert.equal(dhakaDateOf(new Date("2026-12-04T18:00:00.000Z")), "2026-12-05");
  assert.equal(dhakaDateOf(new Date("2026-12-05T17:59:59.999Z")), "2026-12-05");
});

test("বছর/মাস/লিপ-ইয়ার সীমা", () => {
  assert.equal(dhakaDateOf(new Date("2026-12-31T18:00:00Z")), "2027-01-01");
  assert.equal(dhakaDateOf(new Date("2026-12-31T17:59:59Z")), "2026-12-31");
  assert.equal(dhakaDateOf(new Date("2028-02-28T18:00:00Z")), "2028-02-29");
  assert.equal(dhakaDateOf(new Date("2027-02-28T18:00:00Z")), "2027-03-01");
});

test("dhakaDayBounds: [আগের দিন 18:00Z, ওই দিন 18:00Z)", () => {
  const { start, end } = dhakaDayBounds("2026-12-05");
  assert.equal(start.toISOString(), "2026-12-04T18:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-05T18:00:00.000Z");
  assert.equal(end - start, 24 * 3600 * 1000);
});

test("dhakaDayBounds: সীমার ঠিক ভেতর/বাইরের মুহূর্ত ঠিক দিনে পড়ে", () => {
  const inDay = (iso, date) => {
    const { start, end } = dhakaDayBounds(date);
    const t = new Date(iso);
    return t >= start && t < end;
  };
  assert.equal(inDay("2026-12-04T18:00:00.000Z", "2026-12-05"), true); // ঢাকা 00:00
  assert.equal(inDay("2026-12-04T17:59:59.999Z", "2026-12-05"), false); // ঢাকা 23:59:59.999 আগের দিন
  assert.equal(inDay("2026-12-05T17:59:59.999Z", "2026-12-05"), true);
  assert.equal(inDay("2026-12-05T18:00:00.000Z", "2026-12-05"), false);
  // রাত 11:30 ঢাকা (UTC 17:30) একই তারিখে, dhakaDateOf ও bounds একমত
  const t = new Date("2026-12-05T17:30:00Z");
  assert.equal(dhakaDateOf(t), "2026-12-05");
  assert.equal(inDay(t.toISOString(), "2026-12-05"), true);
});

test("dhakaDayBounds: অবৈধ তারিখে ত্রুটি; রেঞ্জ দুই প্রান্ত অন্তর্ভুক্ত", () => {
  assert.throws(() => dhakaDayBounds("2026-13-01"));
  assert.throws(() => dhakaDayBounds("abc"));
  const { start, end } = dhakaRangeBounds("2026-12-01", "2026-12-31");
  assert.equal(start.toISOString(), "2026-11-30T18:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-31T18:00:00.000Z");
});

test("monthRange: ফেব্রুয়ারি (লিপ/নন-লিপ) ও ডিসেম্বর", () => {
  assert.deepEqual(monthRange("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(monthRange("2026-04"), { from: "2026-04-01", to: "2026-04-30" });
  assert.equal(isValidMonth("2026-00"), false);
  assert.equal(isValidMonth("2026-1"), false);
  assert.throws(() => monthRange("bad"));
});

test("bucketOf / enumerateDates / normalizeRange", () => {
  assert.equal(bucketOf("2026-12-05", "daily"), "2026-12-05");
  assert.equal(bucketOf("2026-12-05", "monthly"), "2026-12");
  assert.equal(bucketOf("2026-12-05", "yearly"), "2026");
  assert.deepEqual(enumerateDates("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.deepEqual(enumerateDates("2026-12-05", "2026-12-01"), []);
  assert.equal(enumerateDates("2020-01-01", "2026-12-31", 10).length, 10);
  assert.deepEqual(normalizeRange({ from: "2026-12-01", to: "2026-12-05" }), { ok: true, from: "2026-12-01", to: "2026-12-05" });
  assert.deepEqual(normalizeRange({}, { defaultFrom: "2026-12-01", defaultTo: "2026-12-31" }), { ok: true, from: "2026-12-01", to: "2026-12-31" });
  assert.equal(normalizeRange({ from: "2026-12-05", to: "2026-12-01" }).ok, false);
  assert.equal(normalizeRange({ from: "2000-01-01", to: "2026-12-01" }, { maxDays: 100 }).ok, false);
  assert.equal(normalizeRange({}).ok, false);
});
