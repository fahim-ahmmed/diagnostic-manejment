// রিপোর্ট যাচাই কোড (Pure; random জেনারেটর বাইরে থেকে আসে)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // ০/O, ১/I/L এর মতো গোলমেলে অক্ষর নেই

/** randomInt(n) => 0..n-1 পূর্ণসংখ্যা (সার্ভারে crypto.randomInt) */
export function generateVerifyCode(randomInt, length = 8) {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

export function formatVerifyCode(code) {
  const c = String(code || "");
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** ব্যবহারকারীর লেখা কোড → সংরক্ষিত রূপ (ছোট হাতের, ড্যাশ, স্পেস সহ্য করে) */
export function normalizeVerifyCode(input) {
  return String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const VERIFY_ALPHABET = ALPHABET;
