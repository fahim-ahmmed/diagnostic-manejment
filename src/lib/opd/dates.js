import { isValidDateString } from "../catalog/schedule.js";
import { toBnDigits } from "../money.js";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** আজকের তারিখ (ঢাকার সময়ে) YYYY-MM-DD */
export function todayDhaka(now = new Date()) {
  return new Date(now.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** সিরিয়াল বুকিংয়ের জন্য তারিখ বৈধ কিনা: আজ থেকে maxDays দিনের মধ্যে */
export function checkBookableDate(dateStr, now = new Date(), maxDays = 60) {
  if (!isValidDateString(dateStr)) return { ok: false, code: "invalid_date", message: "তারিখ ঠিক নয়" };
  const today = todayDhaka(now);
  if (dateStr < today) return { ok: false, code: "past_date", message: "আগের তারিখে সিরিয়াল দেওয়া যাবে না" };
  if (dateStr > addDays(today, maxDays)) {
    return { ok: false, code: "too_far", message: `${toBnDigits(maxDays)} দিনের বেশি আগে সিরিয়াল দেওয়া যাবে না` };
  }
  return { ok: true };
}

/** 2026-12-05 → ০৫/১২/২০২৬ */
export function formatDateBn(dateStr) {
  if (!isValidDateString(dateStr)) return String(dateStr ?? "");
  const [y, m, d] = dateStr.split("-");
  return toBnDigits(`${d}/${m}/${y}`);
}
