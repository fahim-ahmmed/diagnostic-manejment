import test from "node:test";
import assert from "node:assert/strict";
import { diffObjects, formatDiffValue } from "../../src/lib/audit-viewer/diff.js";
import { buildAuditFilter, escapeRegex } from "../../src/lib/audit-viewer/query.js";
import { buildSmsLogFilter } from "../../src/lib/sms/query.js";

test("diff: বদল/যোগ/বাদ, নেস্টেড পাথ, অপরিবর্তিত বাদ", () => {
  const before = { status: "active", discount: { percent: 5, reason: "x" }, same: 1, gone: true };
  const after = { status: "cancelled", discount: { percent: 10, reason: "x" }, same: 1, added: "new" };
  const d = diffObjects(before, after);
  assert.deepEqual(d, [
    { path: "added", kind: "added", before: undefined, after: "new" },
    { path: "discount.percent", kind: "changed", before: 5, after: 10 },
    { path: "gone", kind: "removed", before: true, after: undefined },
    { path: "status", kind: "changed", before: "active", after: "cancelled" },
  ]);
  assert.equal(diffObjects(before, after, { includeSame: true }).some((r) => r.kind === "same" && r.path === "same"), true);
});

test("diff: তৈরি (before null) ও মোছা (after null)", () => {
  assert.deepEqual(diffObjects(null, { a: 1, b: { c: 2 } }).map((r) => [r.path, r.kind]), [["a", "added"], ["b.c", "added"]]);
  assert.deepEqual(diffObjects({ a: 1 }, null).map((r) => [r.path, r.kind]), [["a", "removed"]]);
  assert.deepEqual(diffObjects(null, null), []);
  assert.deepEqual(diffObjects({ a: 1 }, { a: 1 }), []);
});

test("diff: অ্যারে সূচকসহ পাথে, ফাঁকা অ্যারে ভরলে খালি কন্টেইনার \"বাদ\" + আইটেম \"যোগ\"", () => {
  const d = diffObjects({ items: [{ n: 1 }, { n: 2 }], tags: [] }, { items: [{ n: 1 }, { n: 3 }, { n: 4 }], tags: ["x"] });
  assert.deepEqual(d.map((r) => [r.path, r.kind]), [["items[1].n", "changed"], ["items[2].n", "added"], ["tags", "removed"], ["tags[0]", "added"]]);
});

test("diff: প্রিমিটিভ before/after এবং সীমা", () => {
  assert.deepEqual(diffObjects("a", "b"), [{ path: "(মান)", kind: "changed", before: "a", after: "b" }]);
  const big = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, i]));
  assert.equal(diffObjects(null, big).length, 300);
});

test("formatDiffValue", () => {
  assert.equal(formatDiffValue(undefined), "");
  assert.equal(formatDiffValue(null), "null");
  assert.equal(formatDiffValue("abc"), "abc");
  assert.equal(formatDiffValue(12), "12");
  assert.equal(formatDiffValue({ a: 1 }), '{"a":1}');
});

test("escapeRegex", () => {
  assert.equal(escapeRegex("a.b*c"), "a\\.b\\*c");
  assert.equal(new RegExp(escapeRegex("(x)")).test("(x)"), true);
});

test("buildAuditFilter: খালি → {}, উপসর্গ মিল, regex ইনজেকশন নিরাপদ", () => {
  assert.deepEqual(buildAuditFilter({}), {});
  const f = buildAuditFilter({ entity: "invoice", action: "invoice.can" });
  assert.equal(f.entity.test("invoice"), true);
  assert.equal(f.entity.test("my-invoice"), false);
  assert.equal(f.action.test("invoice.cancel"), true);
  assert.equal(f.action.test("invoiceXcancel"), false); // . আক্ষরিক
  const evil = buildAuditFilter({ user: ".*" });
  assert.equal(evil.$or[0].userName.test("রহিম"), false); // ".*" আক্ষরিক টেক্সট হিসেবে ধরা হয়
  assert.equal(evil.$or[0].userName.test("a.*b"), true);
  assert.equal(buildAuditFilter({ userId: "u1", user: "ignored" }).userId, "u1");
  assert.equal(buildAuditFilter({ entityId: " 64f " }).entityId, "64f");
});

test("buildAuditFilter: তারিখ ঢাকার সীমায় (শুরু অন্তর্ভুক্ত, শেষ বাদ), অবৈধ তারিখ উপেক্ষা", () => {
  const f = buildAuditFilter({ from: "2026-12-01", to: "2026-12-06" });
  assert.equal(f.createdAt.$gte.toISOString(), "2026-11-30T18:00:00.000Z");
  assert.equal(f.createdAt.$lt.toISOString(), "2026-12-06T18:00:00.000Z");
  const onlyFrom = buildAuditFilter({ from: "2026-12-01" });
  assert.equal(onlyFrom.createdAt.$lt, undefined);
  assert.deepEqual(buildAuditFilter({ from: "2026-13-45", to: "bad" }), {});
});

test("buildSmsLogFilter", () => {
  assert.deepEqual(buildSmsLogFilter({}), {});
  assert.equal(buildSmsLogFilter({ status: "failed" }).status, "failed");
  assert.equal(buildSmsLogFilter({ status: "hack" }).status, undefined);
  assert.equal(buildSmsLogFilter({ template: "report_ready" }).template, "report_ready");
  const to = buildSmsLogFilter({ to: " ০১৭১২ " }); // বাংলা সংখ্যা ও স্পেস
  assert.equal(to.to.test("01712345678"), true);
  assert.equal(buildSmsLogFilter({ to: "0.*" }).to.test("01712345678"), false);
  const range = buildSmsLogFilter({ from: "2026-12-06", toDate: "2026-12-06" });
  assert.equal(range.createdAt.$lt - range.createdAt.$gte, 24 * 3600 * 1000);
});
