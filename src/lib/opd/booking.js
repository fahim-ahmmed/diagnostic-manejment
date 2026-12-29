import { doctorSlotsForDate } from "../catalog/schedule.js";

/**
 * ডাক্তার ও তারিখ অনুযায়ী কোন স্লটে সিরিয়াল হবে তা ঠিক করে।
 * একটাই স্লট থাকলে নিজে বাছে; একাধিক হলে slotStart দিতে হয়।
 */
export function resolveSlot(doctor, date, slotStart) {
  const slots = doctorSlotsForDate(doctor, date);
  if (!slots.length) {
    return { ok: false, code: "no_slot", message: "এই তারিখে ডাক্তার বসেন না (অথবা ছুটিতে আছেন)" };
  }
  if (slotStart) {
    const slot = slots.find((s) => s.start === slotStart);
    return slot ? { ok: true, slot } : { ok: false, code: "bad_slot", message: "স্লট ঠিক নয়" };
  }
  if (slots.length === 1) return { ok: true, slot: slots[0] };
  return { ok: false, code: "slot_required", message: "কোন সময়ের জন্য সিরিয়াল নেবেন তা বাছুন" };
}
