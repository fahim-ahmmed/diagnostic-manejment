import test from "node:test";
import assert from "node:assert/strict";
import { parseCSV, toCSV } from "../../src/lib/csv.js";

test("সাধারণ CSV", () => {
  assert.deepEqual(parseCSV("a,b,c\n1,2,3\n"), [["a", "b", "c"], ["1", "2", "3"]]);
});

test("CRLF, BOM, ফাঁকা সারি", () => {
  const rows = parseCSV("\uFEFFa,b\r\n\r\n1,2\r\n,\r\n3,4");
  assert.deepEqual(rows, [["a", "b"], ["1", "2"], ["3", "4"]]);
});

test("quote, কমা ও নতুন লাইন ভেতরে", () => {
  const rows = parseCSV('a,b\n"x, y","line1\nline2"\n"he said ""hi""",z');
  assert.deepEqual(rows, [["a", "b"], ["x, y", "line1\nline2"], ['he said "hi"', "z"]]);
});

test("সেমিকোলন ও ট্যাব ডিলিমিটার চেনে", () => {
  assert.deepEqual(parseCSV("a;b\n1;2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCSV("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
});

test("ফাঁকা ইনপুট", () => {
  assert.deepEqual(parseCSV(""), []);
  assert.deepEqual(parseCSV("   \n  "), []);
  assert.deepEqual(parseCSV(null), []);
});

test("toCSV quoting ও roundtrip", () => {
  const rows = [["name", "note"], ["A, B", 'say "x"'], ["বাংলা", 12.5]];
  assert.deepEqual(parseCSV(toCSV(rows)), [["name", "note"], ["A, B", 'say "x"'], ["বাংলা", "12.5"]]);
});

test("toCSV: ফর্মুলা ইনজেকশন আটকায়", () => {
  const out = toCSV([["=HYPERLINK(\"x\")", "+1", "-2", "@a", "ok"]]);
  assert.ok(out.startsWith("\"'=HYPERLINK"));
  assert.ok(out.includes(",'+1,'-2,'@a,ok"));
});
