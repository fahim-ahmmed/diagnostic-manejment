import { fromBnDigits } from "../money.js";

/**
 * বাংলাদেশি মোবাইল নম্বর → 01XXXXXXXXX। +880/880 উপসর্গ, স্পেস/হাইফেন, বাংলা সংখ্যা চলবে।
 * বৈধ না হলে null। (Pure)
 */
export function normalizeBdPhone(input) {
  if (input === null || input === undefined) return null;
  let s = fromBnDigits(String(input)).replace(/[\s\-().]/g, "");
  if (!s) return null;
  if (s.startsWith("+880")) s = "0" + s.slice(4);
  else if (s.startsWith("880")) s = "0" + s.slice(3);
  else if (/^1\d{9}$/.test(s)) s = "0" + s;
  return /^01[3-9]\d{8}$/.test(s) ? s : null;
}
