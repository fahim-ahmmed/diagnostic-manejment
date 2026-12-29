import test from "node:test";
import assert from "node:assert/strict";
import {
  validateSchedule, validateLeaves, doctorSlotsForDate, isValidDateString, weekdayOf,
} from "../../src/lib/catalog/schedule.js";

const slot = (day, start, end, maxSerial = 20) => ({ day, start, end, maxSerial });

test("বৈধ শিডিউল", () => {
  assert.deepEqual(validateSchedule([slot(0, "10:00", "13:00"), slot(0, "16:00", "20:00"), slot(2, "09:00", "12:00")]), []);
  assert.deepEqual(validateSchedule([]), []);
});

test("ভুল ফরম্যাট ও সীমা", () => {
  assert.ok(validateSchedule([slot(7, "10:00", "11:00")]).length);
  assert.ok(validateSchedule([slot(1, "25:00", "11:00")]).length);
  assert.ok(validateSchedule([slot(1, "10:00", "09:00")]).length);
  assert.ok(validateSchedule([slot(1, "10:00", "10:00")]).length);
  assert.ok(validateSchedule([slot(1, "10:00", "11:00", 0)]).length);
  assert.ok(validateSchedule([slot(1, "10:00", "11:00", 501)]).length);
});

test("একই দিনে সময় মিললে ত্রুটি", () => {
  const errs = validateSchedule([slot(3, "10:00", "13:00"), slot(3, "12:00", "15:00")]);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /বুধবার/);
});

test("একই দিনে পরপর স্লট (শেষ = শুরু) ঠিক আছে", () => {
  assert.deepEqual(validateSchedule([slot(3, "10:00", "12:00"), slot(3, "12:00", "14:00")]), []);
});

test("তারিখ যাচাই", () => {
  assert.equal(isValidDateString("2026-12-04"), true);
  assert.equal(isValidDateString("2026-02-30"), false);
  assert.equal(isValidDateString("04-12-2026"), false);
});

test("সপ্তাহের দিন (২০২৬-১২-০৪ শুক্রবার)", () => {
  assert.equal(weekdayOf("2026-12-04"), 5);
  assert.equal(weekdayOf("2026-12-06"), 0);
});

test("ছুটির তালিকা", () => {
  assert.deepEqual(validateLeaves([{ date: "2026-12-25" }]), []);
  assert.equal(validateLeaves([{ date: "2026-12-25" }, { date: "2026-12-25" }]).length, 1);
  assert.equal(validateLeaves([{ date: "xx" }]).length, 1);
});

test("doctorSlotsForDate", () => {
  const doc = {
    active: true,
    schedule: [slot(5, "16:00", "20:00"), slot(5, "09:00", "12:00"), slot(1, "10:00", "12:00")],
    leaves: [{ date: "2026-12-11" }],
  };
  const slots = doctorSlotsForDate(doc, "2026-12-04"); // শুক্রবার
  assert.deepEqual(slots.map((s) => s.start), ["09:00", "16:00"]);
  assert.deepEqual(doctorSlotsForDate(doc, "2026-12-11"), []); // ছুটি
  assert.deepEqual(doctorSlotsForDate(doc, "2026-12-05"), []); // শনিবার নেই
  assert.deepEqual(doctorSlotsForDate({ ...doc, active: false }, "2026-12-04"), []);
  assert.deepEqual(doctorSlotsForDate(doc, "bad"), []);
});

import { scheduleSummary } from "../../src/lib/catalog/schedule.js";

test("scheduleSummary", () => {
  assert.equal(
    scheduleSummary([slot(2, "09:00", "12:00"), slot(0, "16:00", "20:00"), slot(0, "10:00", "13:00")]),
    "রবি 10:00–13:00, রবি 16:00–20:00, মঙ্গল 09:00–12:00"
  );
  assert.equal(scheduleSummary([]), "");
});
