// সাবস্ক্রিপশন পিরিয়ডের হিসাব (Pure, Asia/Dhaka)। তারিখ সবসময় YYYY-MM-DD স্ট্রিং।
// মেয়াদ (subscription.expiresAt) = পিরিয়ড শেষ দিনের ঢাকার ২৩:৫৯:৫৯.৯৯৯।
// গ্রেস/সাসপেনশনের সিদ্ধান্ত নেয় src/lib/tenant/access.js (এখানে সেটা নকল করা হয়নি)।

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const MAX_PERIOD_MONTHS = 36;

export function isValidDateStr(s) {
  const m = DATE_RE.exec(String(s ?? ""));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

export function daysInMonth(year, month1to12) {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

/** একটা মুহূর্ত -> ঢাকার তারিখ */
export function dhakaDateOf(date) {
  return new Date(new Date(date).getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

export function todayDhakaStr(now = new Date()) {
  return dhakaDateOf(now);
}

export function addDaysStr(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** b - a (দিন), দুটোই YYYY-MM-DD */
export function diffDays(aStr, bStr) {
  return Math.round((Date.parse(`${bStr}T00:00:00Z`) - Date.parse(`${aStr}T00:00:00Z`)) / DAY_MS);
}

/**
 * মাস যোগ, মাসের শেষ দিনের নিয়মসহ: লক্ষ্য মাসে ওই দিন না থাকলে মাসের শেষ দিন।
 * anchorDay দিলে (যেমন প্রথম সাবস্ক্রিপশনের দিন ৩১) সেটাই লক্ষ্য দিন, তাই ফেব্রুয়ারির পর আবার ৩১ এ ফেরে (drift হয় না)।
 */
export function addMonthsClamped(dateStr, months, anchorDay) {
  if (!isValidDateStr(dateStr)) throw new Error(`invalid date: ${dateStr}`);
  const [y, m, d] = dateStr.split("-").map(Number);
  const targetIndex = y * 12 + (m - 1) + months;
  const ty = Math.floor(targetIndex / 12);
  const tm = (targetIndex % 12 + 12) % 12 + 1;
  const wanted = Math.max(Number.isInteger(anchorDay) && anchorDay > 0 ? anchorDay : d, 1);
  const day = Math.min(wanted, daysInMonth(ty, tm));
  return `${String(ty).padStart(4, "0")}-${String(tm).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** পিরিয়ড শেষ দিন (শেষ দিনসহ): শুরু + months মাস - ১ দিন */
export function periodEndFor(periodStart, months, anchorDay) {
  return addDaysStr(addMonthsClamped(periodStart, months, anchorDay), -1);
}

/** তারিখ -> সেদিনের শেষ মুহূর্ত (ঢাকা) UTC Date হিসেবে */
export function endOfDayDhaka(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - DHAKA_OFFSET_MS);
}

/**
 * নবায়নের পিরিয়ড। "আজ ও বর্তমান মেয়াদের মধ্যে যেটা পরে" থেকে শুরু:
 *  - মেয়াদ এখনো আছে (শেষ দিন >= আজ): নতুন পিরিয়ড শুরু মেয়াদের পরের দিন (গ্যাপ/ওভারল্যাপ নেই)
 *  - মেয়াদ নেই বা শেষ: শুরু আজ (গ্রেস সময়ে দেরিতে দিলেও আজ থেকে; বিনামূল্যে ফাঁক পূরণ হয় না)
 * ফেরত: { periodStart, periodEnd, newExpiresAt }
 */
export function computeRenewal({ currentExpiresAt, months, now = new Date(), anchorDay }) {
  if (!Number.isInteger(months) || months < 1 || months > MAX_PERIOD_MONTHS) {
    throw new Error(`months must be 1..${MAX_PERIOD_MONTHS}`);
  }
  const today = todayDhakaStr(now);
  let periodStart = today;
  if (currentExpiresAt) {
    const expDate = dhakaDateOf(currentExpiresAt);
    if (expDate >= today) periodStart = addDaysStr(expDate, 1);
  }
  const periodEnd = periodEndFor(periodStart, months, anchorDay);
  return { periodStart, periodEnd, newExpiresAt: endOfDayDhaka(periodEnd) };
}

/** মেয়াদ কখনো কমানো হয় না: বর্তমান ও নতুনের মধ্যে যেটা পরে */
export function laterExpiry(current, candidate) {
  if (!current) return candidate;
  return new Date(current).getTime() >= candidate.getTime() ? new Date(current) : candidate;
}

/** হাতে দেওয়া পিরিয়ড যাচাই; ভুল হলে বাংলা বার্তা সহ { ok:false } */
export function validatePeriod(periodStart, periodEnd) {
  if (!isValidDateStr(periodStart) || !isValidDateStr(periodEnd)) {
    return { ok: false, code: "invalid_date", message: "পিরিয়ডের তারিখ ঠিক নয়" };
  }
  if (periodEnd < periodStart) {
    return { ok: false, code: "period_order", message: "পিরিয়ড শেষ তারিখ শুরুর আগে হতে পারে না" };
  }
  if (periodEnd > addDaysStr(addMonthsClamped(periodStart, MAX_PERIOD_MONTHS), 0)) {
    return { ok: false, code: "period_too_long", message: `একটা পেমেন্টে সর্বোচ্চ ${MAX_PERIOD_MONTHS} মাস` };
  }
  return { ok: true };
}
