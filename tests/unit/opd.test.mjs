import test from "node:test";
import assert from "node:assert/strict";
import { canTransition, nextStatuses, ACTIVE_STATUSES } from "../../src/lib/opd/status.js";
import { todayDhaka, addDays, checkBookableDate, formatDateBn } from "../../src/lib/opd/dates.js";
import { resolveSlot } from "../../src/lib/opd/booking.js";

test("স্ট্যাটাস পরিবর্তনের নিয়ম", () => {
  assert.equal(canTransition("booked", "arrived"), true);
  assert.equal(canTransition("arrived", "seen"), true);
  assert.equal(canTransition("booked", "seen"), false); // উপস্থিত না হয়ে দেখা হয় না
  assert.equal(canTransition("seen", "cancelled"), false);
  assert.equal(canTransition("cancelled", "booked"), false);
  assert.equal(canTransition("no_show", "arrived"), true);
  assert.deepEqual(nextStatuses("unknown"), []);
  assert.deepEqual(ACTIVE_STATUSES, ["booked", "arrived"]);
});

test("ঢাকার আজকের তারিখ (UTC+6)", () => {
  assert.equal(todayDhaka(new Date("2026-12-05T17:59:00Z")), "2026-12-05"); // রাত ১১:৫৯
  assert.equal(todayDhaka(new Date("2026-12-05T18:00:00Z")), "2026-12-06"); // রাত ১২:০০
  assert.equal(todayDhaka(new Date("2026-12-05T00:00:00Z")), "2026-12-05");
});

test("addDays", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("বুকিংযোগ্য তারিখ", () => {
  const now = new Date("2026-12-05T06:00:00Z"); // ঢাকায় ০৫ ডিসেম্বর দুপুর
  assert.equal(checkBookableDate("2026-12-05", now).ok, true);
  assert.equal(checkBookableDate("2026-12-04", now).code, "past_date");
  assert.equal(checkBookableDate("2027-02-03", now).ok, true); // ঠিক ৬০ দিন
  assert.equal(checkBookableDate("2027-02-04", now).code, "too_far");
  assert.equal(checkBookableDate("2026-13-40", now).code, "invalid_date");
});

test("তারিখ বাংলায়", () => {
  assert.equal(formatDateBn("2026-12-05"), "০৫/১২/২০২৬");
});

const doc = {
  active: true,
  schedule: [
    { day: 5, start: "09:00", end: "12:00", maxSerial: 20 },
    { day: 5, start: "16:00", end: "20:00", maxSerial: 30 },
    { day: 1, start: "10:00", end: "12:00", maxSerial: 10 },
  ],
  leaves: [{ date: "2026-12-11" }],
};

test("স্লট নির্ধারণ", () => {
  // ২০২৬-১২-০৪ শুক্রবার (দুটো স্লট), ২০২৬-১২-০৭ সোমবার (একটা)
  assert.equal(resolveSlot(doc, "2026-12-04").code, "slot_required");
  assert.equal(resolveSlot(doc, "2026-12-04", "16:00").slot.maxSerial, 30);
  assert.equal(resolveSlot(doc, "2026-12-04", "17:00").code, "bad_slot");
  assert.equal(resolveSlot(doc, "2026-12-07").slot.start, "10:00");
  assert.equal(resolveSlot(doc, "2026-12-05").code, "no_slot"); // শনিবার নেই
  assert.equal(resolveSlot(doc, "2026-12-11").code, "no_slot"); // ছুটি
});
