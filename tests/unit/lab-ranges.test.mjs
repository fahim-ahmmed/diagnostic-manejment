import test from "node:test";
import assert from "node:assert/strict";
import {
  ageInYears, parseNumeric, pickRange, formatRange, evaluateValue, evaluateResults, missingRequired, hasAbnormal,
} from "../../src/lib/lab/ranges.js";

const hb = {
  key: "hb", name: "Hemoglobin", unit: "g/dL", type: "number",
  refRanges: [
    { gender: "male", minAgeYears: 12, low: 13, high: 17 },
    { gender: "female", minAgeYears: 12, low: 12, high: 15.5 },
    { maxAgeYears: 12, low: 11, high: 14 },
  ],
  criticalLow: 7, criticalHigh: 20, plausibleMin: 2, plausibleMax: 25,
};

test("বয়স রূপান্তর", () => {
  assert.equal(ageInYears(25, "year"), 25);
  assert.equal(ageInYears(6, "month"), 0.5);
  assert.ok(Math.abs(ageInYears(365.25, "day") - 1) < 1e-9);
  assert.equal(ageInYears(-1), null);
  assert.equal(ageInYears("x"), null);
});

test("সংখ্যা পার্স (বাংলা সংখ্যা, কমা)", () => {
  assert.equal(parseNumeric("১২.৫"), 12.5);
  assert.equal(parseNumeric("1,200"), 1200);
  assert.equal(parseNumeric("abc"), null);
  assert.equal(parseNumeric("12."), null);
  assert.equal(parseNumeric(""), null);
});

test("রেঞ্জ বাছাই: লিঙ্গ ও বয়স; সীমা max বাদ", () => {
  assert.equal(pickRange(hb.refRanges, { gender: "male", ageYears: 30 }).low, 13);
  assert.equal(pickRange(hb.refRanges, { gender: "female", ageYears: 30 }).low, 12);
  assert.equal(pickRange(hb.refRanges, { gender: "male", ageYears: 5 }).low, 11); // শিশু
  assert.equal(pickRange(hb.refRanges, { gender: "male", ageYears: 12 }).low, 13); // ১২ বছর = প্রাপ্তবয়স্ক রেঞ্জ
  assert.equal(pickRange(hb.refRanges, { gender: "male", ageYears: 11.99 }).low, 11);
  assert.equal(pickRange([], { gender: "male", ageYears: 5 }), null);
});

test("নির্দিষ্ট রেঞ্জ জেনেরিকের আগে", () => {
  const ranges = [{ low: 1, high: 2 }, { gender: "female", low: 3, high: 4 }];
  assert.equal(pickRange(ranges, { gender: "female", ageYears: 20 }).low, 3);
  assert.equal(pickRange(ranges, { gender: "male", ageYears: 20 }).low, 1);
});

test("রেঞ্জ ফরম্যাট", () => {
  assert.equal(formatRange({ low: 13, high: 17 }), "13 – 17");
  assert.equal(formatRange({ low: 5 }), "≥ 5");
  assert.equal(formatRange({ high: 200 }), "≤ 200");
  assert.equal(formatRange({ text: "Negative" }), "Negative");
  assert.equal(formatRange(null), "");
});

test("ফ্ল্যাগ: N/H/L/C", () => {
  const p = { gender: "male", ageYears: 30 };
  assert.equal(evaluateValue(hb, "14", p).flag, "N");
  assert.equal(evaluateValue(hb, "13", p).flag, "N"); // সীমায় = স্বাভাবিক
  assert.equal(evaluateValue(hb, "12.9", p).flag, "L");
  assert.equal(evaluateValue(hb, "17.1", p).flag, "H");
  assert.equal(evaluateValue(hb, "7", p).flag, "C"); // ≤ criticalLow
  assert.equal(evaluateValue(hb, "6.5", p).flag, "C");
  assert.equal(evaluateValue(hb, "20", p).flag, "C"); // ≥ criticalHigh
  assert.equal(evaluateValue(hb, "১৪", p).flag, "N"); // বাংলা সংখ্যা
});

test("ফ্ল্যাগ: রেঞ্জ না থাকলে ফ্ল্যাগ ফাঁকা, প্রশ্নবোধক মানে ত্রুটি", () => {
  const p = { name: "X", type: "number" };
  assert.equal(evaluateValue(p, "5", {}).flag, "");
  assert.equal(evaluateValue(p, "abc", {}).ok, false);
  assert.equal(evaluateValue(p, "", {}).empty, true);
});

test("কোয়ালিফায়ার মান (<0.5, >100) গ্রহণযোগ্য, ফ্ল্যাগ ছাড়া", () => {
  const r = evaluateValue(hb, "<0.5", { gender: "male", ageYears: 30 });
  assert.equal(r.ok, true);
  assert.equal(r.flag, "");
  assert.equal(r.value, "<0.5");
});

test("অসম্ভব মানে সতর্কতা", () => {
  const r = evaluateValue(hb, "90", { gender: "male", ageYears: 30 });
  assert.equal(r.ok, true);
  assert.match(r.warning, /অস্বাভাবিক/);
  assert.equal(r.flag, "C");
});

test("select ও text ধরন", () => {
  const sel = { name: "Result", type: "select", options: ["Positive", "Negative"] };
  assert.equal(evaluateValue(sel, "Positive").ok, true);
  assert.equal(evaluateValue(sel, "Maybe").ok, false);
  assert.equal(evaluateValue({ name: "Note", type: "text" }, "ঠিক আছে").ok, true);
});

test("evaluateResults + missingRequired + hasAbnormal", () => {
  const params = [hb, { key: "note", name: "Note", type: "text", optional: true }, { key: "wbc", name: "WBC", type: "number", refRanges: [{ low: 4, high: 11 }] }];
  const r = evaluateResults(params, { hb: "9", wbc: "" }, { age: 30, ageUnit: "year", gender: "male" });
  assert.equal(r.rows.length, 3);
  assert.equal(r.rows[0].flag, "L");
  assert.equal(r.filled, 1);
  assert.deepEqual(missingRequired(r.rows), ["WBC"]);
  assert.equal(hasAbnormal(r.rows), true);
  const bad = evaluateResults(params, { hb: "x" }, { age: 30, ageUnit: "year", gender: "male" });
  assert.equal(bad.errors.length, 1);
});

test("শিশুর মাসে বয়স অনুযায়ী রেঞ্জ", () => {
  const r = evaluateResults([hb], { hb: "12" }, { age: 6, ageUnit: "month", gender: "female" });
  assert.equal(r.rows[0].range, "11 – 14");
  assert.equal(r.rows[0].flag, "N");
});
