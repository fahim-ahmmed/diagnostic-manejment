import test from "node:test";
import assert from "node:assert/strict";
import {
  addMonthsClamped, periodEndFor, computeRenewal, endOfDayDhaka, dhakaDateOf, todayDhakaStr,
  laterExpiry, validatePeriod, isValidDateStr, diffDays, addDaysStr,
} from "../../src/lib/subscription/period.js";

test("তারিখ যাচাই", () => {
  assert.ok(isValidDateStr("2028-02-29"));
  assert.ok(!isValidDateStr("2027-02-29"));
  assert.ok(!isValidDateStr("2026-13-01"));
  assert.ok(!isValidDateStr("26-1-1"));
});

test("মাস যোগ: মাসের শেষ দিনের নিয়ম", () => {
  assert.equal(addMonthsClamped("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonthsClamped("2028-01-31", 1), "2028-02-29"); // লিপ ইয়ার
  assert.equal(addMonthsClamped("2026-03-31", 1), "2026-04-30");
  assert.equal(addMonthsClamped("2026-12-15", 1), "2027-01-15"); // বছর পেরোনো
  assert.equal(addMonthsClamped("2026-01-31", 12), "2027-01-31");
  assert.equal(addMonthsClamped("2026-11-30", 3), "2027-02-28");
});

test("anchorDay: ফেব্রুয়ারির পর আবার ৩১ এ ফেরে (drift নেই)", () => {
  assert.equal(addMonthsClamped("2026-02-28", 1, 31), "2026-03-31");
  assert.equal(addMonthsClamped("2026-03-31", 1, 31), "2026-04-30");
  assert.equal(addMonthsClamped("2026-04-30", 1, 31), "2026-05-31");
  assert.equal(addMonthsClamped("2026-02-28", 1), "2026-03-28"); // anchor ছাড়া drift হয়
});

test("পিরিয়ড শেষ দিন (শেষ দিনসহ)", () => {
  assert.equal(periodEndFor("2026-12-06", 1), "2027-01-05");
  assert.equal(periodEndFor("2026-01-01", 12), "2026-12-31");
  assert.equal(periodEndFor("2026-01-31", 1), "2026-02-27");
  assert.equal(periodEndFor("2026-02-28", 1, 31), "2026-03-30");
});

test("ঢাকার তারিখ: UTC রাত ১৮:০০ এর পর ঢাকায় পরের দিন", () => {
  assert.equal(dhakaDateOf(new Date("2026-12-05T17:59:59Z")), "2026-12-05");
  assert.equal(dhakaDateOf(new Date("2026-12-05T18:00:00Z")), "2026-12-06");
  assert.equal(todayDhakaStr(new Date("2026-12-31T20:00:00Z")), "2027-01-01");
});

test("endOfDayDhaka: দিনের শেষ মুহূর্ত, ঢাকার হিসেবে", () => {
  const d = endOfDayDhaka("2026-12-31");
  assert.equal(d.toISOString(), "2026-12-31T17:59:59.999Z");
  assert.equal(dhakaDateOf(d), "2026-12-31");
});

test("renewal: চালু মেয়াদ থাকলে পরের দিন থেকে", () => {
  const now = new Date("2026-12-06T04:00:00Z"); // ঢাকা ২০২৬-১২-০৬
  const current = endOfDayDhaka("2026-12-20");
  const r = computeRenewal({ currentExpiresAt: current, months: 1, now });
  assert.equal(r.periodStart, "2026-12-21");
  assert.equal(r.periodEnd, "2027-01-20");
  assert.equal(dhakaDateOf(r.newExpiresAt), "2027-01-20");
});

test("renewal: মেয়াদের শেষ দিনেই নবায়ন করলে পরের দিন থেকে", () => {
  const now = new Date("2026-12-20T10:00:00Z");
  const r = computeRenewal({ currentExpiresAt: endOfDayDhaka("2026-12-20"), months: 1, now });
  assert.equal(r.periodStart, "2026-12-21");
});

test("renewal: মেয়াদ শেষ হয়ে গেলে আজ থেকে", () => {
  const now = new Date("2026-12-06T04:00:00Z");
  const r = computeRenewal({ currentExpiresAt: endOfDayDhaka("2026-11-01"), months: 3, now });
  assert.equal(r.periodStart, "2026-12-06");
  assert.equal(r.periodEnd, "2027-03-05");
});

test("renewal: মেয়াদ না থাকলে আজ থেকে; months যাচাই", () => {
  const now = new Date("2026-12-06T04:00:00Z");
  assert.equal(computeRenewal({ currentExpiresAt: null, months: 12, now }).periodEnd, "2027-12-05");
  assert.throws(() => computeRenewal({ months: 0, now }));
  assert.throws(() => computeRenewal({ months: 1.5, now }));
  assert.throws(() => computeRenewal({ months: 99, now }));
});

test("renewal: মাসের শেষে শুরু (৩১ জানুয়ারি + ১ মাস)", () => {
  const now = new Date("2026-01-31T04:00:00Z");
  const r = computeRenewal({ currentExpiresAt: null, months: 1, now });
  assert.equal(r.periodEnd, "2026-02-27");
  const next = computeRenewal({ currentExpiresAt: r.newExpiresAt, months: 1, now: new Date("2026-02-10T04:00:00Z"), anchorDay: 31 });
  assert.equal(next.periodStart, "2026-02-28");
  assert.equal(next.periodEnd, "2026-03-30");
});

test("laterExpiry কখনো মেয়াদ কমায় না", () => {
  const a = new Date("2027-01-01T00:00:00Z");
  const b = new Date("2026-06-01T00:00:00Z");
  assert.equal(laterExpiry(a, b).getTime(), a.getTime());
  assert.equal(laterExpiry(b, a).getTime(), a.getTime());
  assert.equal(laterExpiry(null, b).getTime(), b.getTime());
});

test("validatePeriod", () => {
  assert.equal(validatePeriod("2026-12-01", "2026-12-31").ok, true);
  assert.equal(validatePeriod("2026-12-31", "2026-12-01").code, "period_order");
  assert.equal(validatePeriod("2026-02-30", "2026-03-01").code, "invalid_date");
  assert.equal(validatePeriod("2026-01-01", "2030-01-01").code, "period_too_long");
});

test("diffDays / addDaysStr", () => {
  assert.equal(diffDays("2026-12-06", "2026-12-20"), 14);
  assert.equal(diffDays("2026-12-20", "2026-12-06"), -14);
  assert.equal(addDaysStr("2026-12-31", 1), "2027-01-01");
});
