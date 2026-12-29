// ডাক্তারের সাপ্তাহিক শিডিউল ও ছুটি (Pure)। day: ০=রবি ... ৬=শনি

export const WEEKDAYS_BN = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(s) {
  if (!DATE_RE.test(String(s))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function weekdayOf(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

/** বৈধ হলে খালি তালিকা, নইলে ত্রুটির বার্তার তালিকা */
export function validateSchedule(schedule = []) {
  const errors = [];
  if (!Array.isArray(schedule)) return ["শিডিউল তালিকা হতে হবে"];

  schedule.forEach((s, i) => {
    const label = `${i + 1} নং স্লট`;
    if (!Number.isInteger(s?.day) || s.day < 0 || s.day > 6) errors.push(`${label}: দিন ঠিক নয়`);
    if (!HHMM.test(s?.start ?? "")) errors.push(`${label}: শুরুর সময় ঠিক নয়`);
    if (!HHMM.test(s?.end ?? "")) errors.push(`${label}: শেষের সময় ঠিক নয়`);
    if (HHMM.test(s?.start ?? "") && HHMM.test(s?.end ?? "") && s.end <= s.start) {
      errors.push(`${label}: শেষের সময় শুরুর পরে হতে হবে`);
    }
    if (!Number.isInteger(s?.maxSerial) || s.maxSerial < 1 || s.maxSerial > 500) {
      errors.push(`${label}: সর্বোচ্চ সিরিয়াল ১ থেকে ৫০০ এর মধ্যে হতে হবে`);
    }
  });

  if (errors.length) return errors;

  for (let day = 0; day < 7; day++) {
    const slots = schedule.filter((s) => s.day === day).sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < slots.length; i++) {
      if (slots[i].start < slots[i - 1].end) {
        errors.push(`${WEEKDAYS_BN[day]}: সময় একে অপরের সাথে মিলে যাচ্ছে`);
        break;
      }
    }
  }
  return errors;
}

export function validateLeaves(leaves = []) {
  const errors = [];
  if (!Array.isArray(leaves)) return ["ছুটির তালিকা ঠিক নয়"];
  const seen = new Set();
  leaves.forEach((l, i) => {
    if (!isValidDateString(l?.date)) errors.push(`${i + 1} নং ছুটির তারিখ ঠিক নয়`);
    else if (seen.has(l.date)) errors.push(`${l.date} তারিখ দুবার আছে`);
    else seen.add(l.date);
  });
  return errors;
}

/** নির্দিষ্ট তারিখে ডাক্তারের স্লট (ছুটি থাকলে খালি)। ফেজ ৪ এর সিরিয়াল বুকিং এটা ব্যবহার করবে */
export function doctorSlotsForDate(doctor, dateStr) {
  if (!doctor || doctor.active === false || !isValidDateString(dateStr)) return [];
  if ((doctor.leaves || []).some((l) => l.date === dateStr)) return [];
  const wd = weekdayOf(dateStr);
  return (doctor.schedule || [])
    .filter((s) => s.day === wd)
    .sort((a, b) => a.start.localeCompare(b.start));
}

export const WEEKDAYS_SHORT_BN = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];

/** তালিকার জন্য এক লাইনের সারাংশ: "রবি 10:00–13:00, রবি 16:00–20:00, মঙ্গল 09:00–12:00" */
export function scheduleSummary(schedule = []) {
  return [...schedule]
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
    .map((s) => `${WEEKDAYS_SHORT_BN[s.day]} ${s.start}–${s.end}`)
    .join(", ");
}
