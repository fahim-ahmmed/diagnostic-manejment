// ল্যাব ফলাফলের রেফারেন্স রেঞ্জ ও ফ্ল্যাগ (Pure)
// ফ্ল্যাগ: N = স্বাভাবিক, H = বেশি, L = কম, C = ক্রিটিক্যাল, "" = বিচার করা যায়নি/ফাঁকা
import { fromBnDigits } from "../money.js";

export function ageInYears(age, unit = "year") {
  const a = Number(age);
  if (!Number.isFinite(a) || a < 0) return null;
  if (unit === "month") return a / 12;
  if (unit === "day") return a / 365.25;
  return a;
}

export function parseNumeric(value) {
  if (value === null || value === undefined) return null;
  const s = fromBnDigits(String(value)).trim().replace(/,/g, "");
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

const QUALIFIED = /^[<>]=?\s*\d+(\.\d+)?$/; // যেমন "<0.5", ">100"

function specificity(r) {
  return (r.gender && r.gender !== "any" ? 2 : 0) + (r.minAgeYears != null ? 1 : 0) + (r.maxAgeYears != null ? 1 : 0);
}

/**
 * বয়স (বছরে) ও লিঙ্গ অনুযায়ী সবচেয়ে নির্দিষ্ট রেঞ্জ।
 * বয়সের সীমা: minAgeYears অন্তর্ভুক্ত, maxAgeYears বাদ (০-১২ ও ১২-১৮ মেলে না)।
 */
export function pickRange(refRanges = [], { gender, ageYears } = {}) {
  const matches = (refRanges || []).filter((r) => {
    const genderOk = !r.gender || r.gender === "any" || r.gender === gender;
    const minOk = r.minAgeYears == null || (ageYears != null && ageYears >= r.minAgeYears);
    const maxOk = r.maxAgeYears == null || (ageYears != null && ageYears < r.maxAgeYears);
    return genderOk && minOk && maxOk;
  });
  matches.sort((a, b) => specificity(b) - specificity(a));
  return matches[0] ?? null;
}

export function formatRange(r) {
  if (!r) return "";
  if (r.text) return String(r.text);
  const hasLow = r.low != null;
  const hasHigh = r.high != null;
  if (hasLow && hasHigh) return `${r.low} – ${r.high}`;
  if (hasLow) return `≥ ${r.low}`;
  if (hasHigh) return `≤ ${r.high}`;
  return "";
}

/**
 * একটা প্যারামিটারের একটা মান যাচাই ও ফ্ল্যাগ।
 * param: { name, type: number|text|select, options?, refRanges?, criticalLow?, criticalHigh?, plausibleMin?, plausibleMax? }
 * patient: { gender, ageYears }
 */
export function evaluateValue(param, rawValue, patient = {}) {
  const value = rawValue === null || rawValue === undefined ? "" : String(rawValue).trim();
  const range = pickRange(param.refRanges, patient);
  const rangeText = formatRange(range);

  if (value === "") return { ok: true, empty: true, value: "", flag: "", range: rangeText };

  if (param.type === "select") {
    if (!(param.options || []).includes(value)) {
      return { ok: false, error: `${param.name}: তালিকা থেকে বাছুন`, value, flag: "", range: rangeText };
    }
    return { ok: true, value, flag: "", range: rangeText };
  }

  if (param.type !== "number") return { ok: true, value, flag: "", range: rangeText };

  const normalized = fromBnDigits(value);
  if (QUALIFIED.test(normalized)) return { ok: true, value: normalized, flag: "", range: rangeText };

  const n = parseNumeric(value);
  if (n === null) return { ok: false, error: `${param.name}: সংখ্যা লিখুন`, value, flag: "", range: rangeText };

  let flag = "N";
  if (param.criticalLow != null && n <= param.criticalLow) flag = "C";
  else if (param.criticalHigh != null && n >= param.criticalHigh) flag = "C";
  else if (range && range.low != null && n < range.low) flag = "L";
  else if (range && range.high != null && n > range.high) flag = "H";
  else if (!range || (range.low == null && range.high == null)) flag = "";

  let warning = "";
  if ((param.plausibleMin != null && n < param.plausibleMin) || (param.plausibleMax != null && n > param.plausibleMax)) {
    warning = `${param.name}: মানটি অস্বাভাবিক (${n}), আবার যাচাই করুন`;
  }
  return { ok: true, value: normalized, numeric: n, flag, range: rangeText, warning };
}

/**
 * সব প্যারামিটারের মান যাচাই।
 * values: { [key]: string }; patient: { age, ageUnit, gender }
 * ফেরত: { rows, errors, warnings, filled }
 */
export function evaluateResults(parameters, values = {}, patient = {}) {
  const ctx = { gender: patient.gender, ageYears: ageInYears(patient.age, patient.ageUnit) };
  const rows = [];
  const errors = [];
  const warnings = [];
  let filled = 0;

  for (const p of parameters) {
    const r = evaluateValue(p, values[p.key], ctx);
    if (!r.ok) errors.push(r.error);
    if (r.warning) warnings.push(r.warning);
    if (!r.empty) filled++;
    rows.push({
      key: p.key,
      name: p.name,
      unit: p.unit || "",
      type: p.type,
      value: r.value,
      flag: r.flag,
      range: r.range,
      optional: !!p.optional,
    });
  }
  return { rows, errors, warnings, filled };
}

/** জমা দেওয়ার সময়: ঐচ্ছিক নয় এমন প্যারামিটার ফাঁকা থাকলে নামগুলো ফেরত দেয় */
export function missingRequired(rows) {
  return rows.filter((r) => !r.optional && r.value === "").map((r) => r.name);
}

export function hasAbnormal(rows) {
  return rows.some((r) => r.flag === "H" || r.flag === "L" || r.flag === "C");
}
