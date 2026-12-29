import test from "node:test";
import assert from "node:assert/strict";
import { canTransition, canEnterResults, hasApprovedReport, LAB_STATUSES } from "../../src/lib/lab/status.js";
import { code39Bars, code39Valid, CODE39_PATTERNS } from "../../src/lib/lab/barcode.js";
import { generateVerifyCode, formatVerifyCode, normalizeVerifyCode, VERIFY_ALPHABET } from "../../src/lib/lab/verify.js";
import { pickSignatories } from "../../src/lib/lab/signatories.js";
import { validateParameters } from "../../src/lib/lab/template-validate.js";

test("স্ট্যাটাস মেশিন: স্বাভাবিক পথ", () => {
  const path = ["ordered", "sample_collected", "processing", "result_entered", "approved", "delivered"];
  for (let i = 0; i < path.length - 1; i++) assert.equal(canTransition(path[i], path[i + 1]), true, path[i]);
  assert.deepEqual(LAB_STATUSES, path);
});

test("স্ট্যাটাস মেশিন: নিষিদ্ধ লাফ", () => {
  assert.equal(canTransition("ordered", "approved"), false);
  assert.equal(canTransition("ordered", "result_entered"), false);
  assert.equal(canTransition("processing", "approved"), false); // জমা না দিয়ে অনুমোদন নয়
  assert.equal(canTransition("delivered", "approved"), false);
  assert.equal(canTransition("approved", "processing"), false);
});

test("স্ট্যাটাস মেশিন: সংশোধন (reopen) ও ফেরত", () => {
  assert.equal(canTransition("approved", "result_entered"), true);
  assert.equal(canTransition("delivered", "result_entered"), true);
  assert.equal(canTransition("result_entered", "processing"), true);
  assert.equal(canTransition("sample_collected", "result_entered"), true); // processing বাদ দেওয়া যায়
});

test("ফলাফল এন্ট্রির অবস্থা ও অনুমোদিত রিপোর্ট", () => {
  assert.equal(canEnterResults("ordered"), false);
  assert.equal(canEnterResults("processing"), true);
  assert.equal(canEnterResults("approved"), false);
  assert.equal(hasApprovedReport({ currentVersion: 1 }), true);
  assert.equal(hasApprovedReport({ currentVersion: 0 }), false);
  assert.equal(hasApprovedReport({}), false);
});

test("Code39: টেবিল কাঠামো ঠিক (৪৪টি অনন্য, প্রতিটায় ৩টা চওড়া, ৯ এলিমেন্ট)", () => {
  const entries = Object.entries(CODE39_PATTERNS);
  assert.equal(entries.length, 44);
  assert.equal(new Set(entries.map(([, p]) => p)).size, 44);
  for (const [ch, p] of entries) {
    assert.equal(p.length, 9, ch);
    assert.equal([...p].filter((x) => x === "w").length, 3, ch);
  }
});

test("Code39: ডিজিট ০-৯ এর কাঠামো (চওড়া এলিমেন্টের অবস্থান ভিন্ন, ১ম বার ও শেষ বার সবসময় বার)", () => {
  const bars = code39Bars("S26-000123");
  assert.ok(bars.bars.length > 0);
  // প্রতিটা অক্ষরে ৫টা বার; মোট অক্ষর = ১০ + ২ স্টার
  assert.equal(bars.bars.length, 12 * 5);
  assert.ok(bars.width > bars.bars.at(-1).x);
  // বার একে অপরের ওপর পড়ে না
  for (let i = 1; i < bars.bars.length; i++) assert.ok(bars.bars[i].x >= bars.bars[i - 1].x + bars.bars[i - 1].width);
});

test("Code39: অবৈধ অক্ষর", () => {
  assert.equal(code39Valid("S26-000123"), true);
  assert.equal(code39Valid("abc"), false); // ছোট হাতের নয়
  assert.equal(code39Valid("A*B"), false);
  assert.equal(code39Valid(""), false);
  assert.throws(() => code39Bars("a b"));
});

test("যাচাই কোড", () => {
  let n = 0;
  const code = generateVerifyCode(() => n++ % VERIFY_ALPHABET.length);
  assert.equal(code.length, 8);
  assert.ok([...code].every((c) => VERIFY_ALPHABET.includes(c)));
  assert.ok(!/[01OIL]/.test(VERIFY_ALPHABET));
  assert.equal(formatVerifyCode("ABCD2345"), "ABCD-2345");
  assert.equal(normalizeVerifyCode(" abcd-2345 "), "ABCD2345");
  assert.equal(normalizeVerifyCode(null), "");
});

test("স্বাক্ষরকারী নির্বাচন", () => {
  const sigs = [
    { id: "a", name: "Dr. A", testCodes: "" },
    { id: "b", name: "Dr. B", testCodes: "usg-wa, ECG" },
    { id: "c", name: "Dr. C", testCodes: "CBC" },
  ];
  assert.deepEqual(pickSignatories(sigs, ["CBC"]).map((s) => s.id), ["a", "c"]);
  assert.deepEqual(pickSignatories(sigs, ["USG-WA", "cbc"]).map((s) => s.id), ["a", "b", "c"]);
  assert.deepEqual(pickSignatories(sigs, ["XYZ"]).map((s) => s.id), ["a"]);
  assert.deepEqual(pickSignatories(undefined, ["X"]), []);
});

test("টেমপ্লেট যাচাই", () => {
  const ok = [{ key: "hb", name: "Hb", type: "number", refRanges: [{ gender: "male", low: 13, high: 17 }], criticalLow: 7, criticalHigh: 20 }];
  assert.deepEqual(validateParameters(ok), []);
  assert.equal(validateParameters([]).length, 1);
  assert.ok(validateParameters([{ key: "Hb", name: "x", type: "number" }]).length); // বড় হাতের key
  assert.ok(validateParameters([ok[0], ok[0]]).some((e) => /দুবার/.test(e)));
  assert.ok(validateParameters([{ key: "a", name: "A", type: "select", options: ["x"] }]).length);
  assert.ok(validateParameters([{ key: "a", name: "A", type: "number", refRanges: [{ low: 10, high: 5 }] }]).length);
  assert.ok(validateParameters([{ key: "a", name: "A", type: "number", refRanges: [{ minAgeYears: 10, maxAgeYears: 10, low: 1, high: 2 }] }]).length);
  assert.ok(validateParameters([{ key: "a", name: "A", type: "number", criticalLow: 15, refRanges: [{ low: 10, high: 20 }] }]).length);
  assert.ok(validateParameters([{ key: "a", name: "A", type: "bogus" }]).length);
  assert.ok(validateParameters([{ key: "a", name: "", type: "text" }]).length);
});
