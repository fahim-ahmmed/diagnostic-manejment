// টাকার হিসাব: সব পরিমাণ পূর্ণসংখ্যা পয়সায়। কখনো float নয়। (Pure)

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBnDigits(value) {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function fromBnDigits(value) {
  return String(value).replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/**
 * টাকা (সংখ্যা বা স্ট্রিং, বাংলা সংখ্যাও চলবে) → পয়সা (পূর্ণসংখ্যা)।
 * অবৈধ হলে null। সর্বোচ্চ ২ দশমিক ঘর, ঋণাত্মক নয়।
 */
export function takaToPaisa(input) {
  if (input === null || input === undefined) return null;
  const s = fromBnDigits(String(input)).replace(/[,\s৳]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const paisa = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(paisa) ? paisa : null;
}

/** পয়সা → "450" বা "450.50" (CSV/ইনপুট ফিল্ডের জন্য, ইংরেজি সংখ্যা) */
export function paisaToTakaString(paisa) {
  const p = Math.trunc(Number(paisa) || 0);
  const whole = Math.floor(p / 100);
  const rem = p % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

// ভারতীয়/বাংলাদেশি গ্রুপিং: ১,২৫,০০০
function groupBd(n) {
  const s = String(n);
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** পয়সা → "৳ ১,২৫০" বা "৳ ১,২৫০.৫০" */
export function formatBDT(paisa) {
  const p = Math.trunc(Number(paisa) || 0);
  const neg = p < 0;
  const abs = Math.abs(p);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const text = groupBd(whole) + (rem ? `.${String(rem).padStart(2, "0")}` : "");
  return `${neg ? "-" : ""}৳ ${toBnDigits(text)}`;
}

/**
 * পয়সার একটা অঙ্কের শতাংশ (দশমিকসহ, সর্বোচ্চ ২ ঘর), পূর্ণসংখ্যা অঙ্কে, half-up রাউন্ডিং।
 * ডিসকাউন্ট, ভ্যাট, কমিশন সব জায়গায় শুধু এই ফাংশন ব্যবহার করবেন।
 * percentOf(45000, 5) === 2250
 */
export function percentOf(amountPaisa, percent) {
  const amount = Math.trunc(Number(amountPaisa));
  const p = Number(percent);
  if (!Number.isFinite(amount) || !Number.isFinite(p) || amount === 0 || p <= 0) return 0;
  if (amount < 0) return -percentOf(-amount, p);
  const basisPoints = Math.round(p * 100);
  return Math.floor((amount * basisPoints + 5000) / 10000);
}

export const formatTaka = formatBDT;
