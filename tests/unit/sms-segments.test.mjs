import test from "node:test";
import assert from "node:assert/strict";
import { countSmsSegments, isGsm7, LIMITS } from "../../src/lib/sms/segments.js";

test("খালি টেক্সটে ০ সেগমেন্ট", () => {
  assert.equal(countSmsSegments("").segments, 0);
  assert.equal(countSmsSegments(null).segments, 0);
  assert.equal(countSmsSegments(undefined).length, 0);
});

test("GSM: ১৬০ পর্যন্ত ১ সেগমেন্ট, তারপর ১৫৩ করে", () => {
  const g = (n) => countSmsSegments("a".repeat(n));
  assert.deepEqual([g(1).encoding, g(1).segments], ["GSM", 1]);
  assert.equal(g(160).segments, 1);
  assert.equal(g(160).remaining, 0);
  assert.equal(g(161).segments, 2);
  assert.equal(g(161).perSegment, 153);
  assert.equal(g(306).segments, 2); // 153*2
  assert.equal(g(307).segments, 3);
});

test("GSM এক্সটেনশন অক্ষর (€ { } [ ] ~ ^ \\ |) ২ ইউনিট ধরে", () => {
  assert.equal(countSmsSegments("€").length, 2);
  assert.equal(countSmsSegments("€".repeat(80)).segments, 1); // ১৬০ ইউনিট
  assert.equal(countSmsSegments("€".repeat(81)).segments, 2); // ১৬২ ইউনিট
  assert.equal(countSmsSegments("[x]").length, 5);
  assert.equal(countSmsSegments("[x]").encoding, "GSM");
});

test("বাংলা = ইউনিকোড: ৭০ পর্যন্ত ১ সেগমেন্ট, তারপর ৬৭ করে", () => {
  const b = (n) => countSmsSegments("আ".repeat(n));
  assert.equal(b(1).encoding, "UNICODE");
  assert.equal(b(70).segments, 1);
  assert.equal(b(70).perSegment, 70);
  assert.equal(b(71).segments, 2);
  assert.equal(b(71).perSegment, 67);
  assert.equal(b(134).segments, 2); // 67*2
  assert.equal(b(135).segments, 3);
  assert.equal(b(201).segments, 3); // 67*3
  assert.equal(b(202).segments, 4);
});

test("একটা বাংলা বা অন্য ইউনিকোড অক্ষর মিশলেই পুরোটা ইউনিকোড", () => {
  const r = countSmsSegments("Hello আমি");
  assert.equal(r.encoding, "UNICODE");
  assert.equal(r.length, 9);
  assert.equal(countSmsSegments("Rate ৳500").encoding, "UNICODE");
  assert.equal(countSmsSegments("১২৩").encoding, "UNICODE"); // বাংলা সংখ্যাও ইউনিকোড
});

test("ইমোজি UTF-16 এ ২ ইউনিট", () => {
  assert.equal(countSmsSegments("😀").length, 2);
  assert.equal(countSmsSegments("😀".repeat(35)).segments, 1); // ৭০
  assert.equal(countSmsSegments("😀".repeat(36)).segments, 2); // ৭২
});

test("নতুন লাইন/স্পেস GSM এ বৈধ; ASCII বিরাম চিহ্ন বৈধ", () => {
  assert.equal(isGsm7("Hi!\nOk, 100% (done)."), true);
  assert.equal(isGsm7("a`b"), false); // ব্যাকটিক GSM এ নেই
  assert.equal(isGsm7(""), true);
});

test("LIMITS ধ্রুবক", () => {
  assert.deepEqual(LIMITS, { GSM: { single: 160, multi: 153 }, UNICODE: { single: 70, multi: 67 } });
});
