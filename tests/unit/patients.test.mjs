import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBdPhone } from "../../src/lib/patients/phone.js";
import { formatAge } from "../../src/lib/patients/age.js";
import { formatPatientNo, serialKey } from "../../src/lib/patients/number.js";

test("মোবাইল নম্বর স্বাভাবিকীকরণ", () => {
  assert.equal(normalizeBdPhone("01712345678"), "01712345678");
  assert.equal(normalizeBdPhone("+8801712345678"), "01712345678");
  assert.equal(normalizeBdPhone("8801712345678"), "01712345678");
  assert.equal(normalizeBdPhone("1712345678"), "01712345678");
  assert.equal(normalizeBdPhone("017-1234 5678"), "01712345678");
  assert.equal(normalizeBdPhone("০১৭১২৩৪৫৬৭৮"), "01712345678");
});

test("অবৈধ নম্বর", () => {
  for (const bad of ["", "abc", "0121234567", "0171234567", "017123456789", "02-9876543", null, undefined, "01212345678"]) {
    assert.equal(normalizeBdPhone(bad), null, String(bad));
  }
});

test("বয়স ফরম্যাট", () => {
  assert.equal(formatAge(25, "year"), "২৫ বছর");
  assert.equal(formatAge(6, "month"), "৬ মাস");
  assert.equal(formatAge(10, "day"), "১০ দিন");
  assert.equal(formatAge(0, "year"), "০ বছর");
  assert.equal(formatAge(null), "-");
});

test("রোগী নম্বর ও সিরিয়াল key", () => {
  assert.equal(formatPatientNo("FDC", 123), "FDC-000123");
  assert.equal(formatPatientNo("", 1), "P-000001");
  assert.equal(formatPatientNo("X", 1234567), "X-1234567");
  assert.equal(serialKey("d1", "2026-12-05", "10:00"), "serial:d1:2026-12-05:10:00");
});
