/** রোগী নম্বর: প্রিফিক্স + ৬ অঙ্কের ক্রম, যেমন FDC-000123 */
export function formatPatientNo(prefix, seq) {
  const p = String(prefix || "P").trim() || "P";
  return `${p}-${String(seq).padStart(6, "0")}`;
}

/** সিরিয়াল কাউন্টারের key: ডাক্তার + তারিখ + স্লটের শুরু */
export function serialKey(doctorId, date, slotStart) {
  return `serial:${doctorId}:${date}:${slotStart}`;
}
