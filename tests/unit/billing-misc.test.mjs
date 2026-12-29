import test from "node:test";
import assert from "node:assert/strict";
import { dhakaYear, formatInvoiceNo, invoiceCounterKey, cleanPrefix } from "../../src/lib/billing/number.js";
import { buildInvoiceFilter, LIST_PAGE_SIZE } from "../../src/lib/billing/filters.js";
import { buildPackageItem, buildServiceItem, buildTestItem, buildVisitItem, collectRefIds, isValidItemQty } from "../../src/lib/billing/items.js";
import { serializeInvoice } from "../../src/lib/billing/serialize.js";

test("ইনভয়েস নম্বর: PREFIX-YYYY-000123", () => {
  assert.equal(formatInvoiceNo("FDC", "2026", 123), "FDC-2026-000123");
  assert.equal(formatInvoiceNo("FDC", "2026", 1), "FDC-2026-000001");
  assert.equal(formatInvoiceNo("FDC", "2026", 1234567), "FDC-2026-1234567"); // ৬ অঙ্ক ছাড়ালে কাটে না
  assert.equal(formatInvoiceNo("  ", "2026", 5), "INV-2026-000005");
  assert.equal(cleanPrefix(undefined), "INV");
  assert.equal(invoiceCounterKey("2026"), "invoice:2026");
});

test("বছর ঢাকার সময়ে: ৩১ ডিসেম্বর রাত ১১টা UTC = ঢাকায় নতুন বছর", () => {
  assert.equal(dhakaYear(new Date("2026-12-31T17:59:59Z")), "2026"); // ঢাকায় ২৩:৫৯
  assert.equal(dhakaYear(new Date("2026-12-31T18:00:00Z")), "2027"); // ঢাকায় ০০:০০
  assert.equal(dhakaYear(new Date("2027-01-01T00:00:00Z")), "2027");
});

test("তালিকা ফিল্টার: তারিখ পরিসর, নম্বর, রোগী, অবস্থা", () => {
  const r = buildInvoiceFilter({ from: "2026-12-01", to: "2026-12-06", invoiceNo: "০০০১২৩", q: "০১৭১২", status: "active" });
  assert.deepEqual(r.filter.date, { $gte: "2026-12-01", $lte: "2026-12-06" });
  assert.ok(r.filter.invoiceNo.test("FDC-2026-000123")); // বাংলা সংখ্যা ইংরেজিতে
  assert.ok(r.filter.$or.some((c) => c["patient.phone"]?.test("01712345678")));
  assert.equal(r.filter.status, "active");
  assert.equal(r.page, 1);
});

test("তালিকা ফিল্টার: শুধু বাকি = due>0 ও সক্রিয়", () => {
  const r = buildInvoiceFilter({ dueOnly: "1" });
  assert.deepEqual(r.filter.due, { $gt: 0 });
  assert.equal(r.filter.status, "active");
  assert.equal(buildInvoiceFilter({ dueOnly: "1", status: "cancelled" }).filter.status, "cancelled");
});

test("তালিকা ফিল্টার: ত্রুটি ও regex নিরাপদ", () => {
  assert.ok(buildInvoiceFilter({ from: "2026-13-40" }).error);
  assert.ok(buildInvoiceFilter({ from: "2026-12-06", to: "2026-12-01" }).error);
  const evil = buildInvoiceFilter({ q: ".*(" }); // কোনো ছোঁড়া নয়, অক্ষরগুলো আক্ষরিক
  assert.ok(evil.filter.$or[0]["patient.name"].test(".*("));
  assert.equal(buildInvoiceFilter({ status: "weird" }).filter.status, undefined);
  assert.equal(buildInvoiceFilter({ page: "3" }).page, 3);
  assert.equal(buildInvoiceFilter({ page: "-2" }).page, 1);
  assert.equal(LIST_PAGE_SIZE, 50);
});

const T1 = { _id: "64b000000000000000000011", code: "CBC", name: "CBC", price: 45000 };
const T2 = { _id: "64b000000000000000000012", code: "FBS", name: "FBS", price: 20000 };

test("আইটেম: টেস্ট DB দামে, নিজেকে tests[] তে রাখে", () => {
  const i = buildTestItem(T1);
  assert.equal(i.unitPrice, 45000);
  assert.equal(i.qty, 1);
  assert.deepEqual(i.tests, [{ testId: T1._id, code: "CBC", name: "CBC" }]);
});

test("আইটেম: প্যাকেজ নিজের দামে, ভেতরের টেস্ট খোলা (প্যাকেজের ক্রমে)", () => {
  const pkg = { _id: "64b000000000000000000021", name: "চেকআপ", price: 50000, testIds: [T2._id, T1._id, "64b0000000000000000000ff"] };
  const i = buildPackageItem(pkg, [T1, T2]);
  assert.equal(i.unitPrice, 50000);
  assert.deepEqual(i.tests.map((t) => t.code), ["FBS", "CBC"]); // অজানা id বাদ
});

test("আইটেম: ভিজিট ও সেবা", () => {
  const v = buildVisitItem({ _id: "64b000000000000000000031", name: "ডাঃ সালমা" }, 80000);
  assert.deepEqual([v.type, v.unitPrice, v.doctorName, v.tests.length], ["visit", 80000, "ডাঃ সালমা", 0]);
  const s = buildServiceItem({ name: "  বেড চার্জ ", unitPrice: 150000, qty: 3 });
  assert.deepEqual([s.type, s.name, s.qty], ["service", "বেড চার্জ", 3]);
});

test("আইটেম: qty যাচাই ও refId সংগ্রহ", () => {
  for (const ok of [1, 5, 1000]) assert.equal(isValidItemQty(ok), true);
  for (const bad of [0, -1, 1.5, 1001, "2"]) assert.equal(isValidItemQty(bad), false);
  const ids = collectRefIds([{ type: "test", refId: "a" }, { type: "test", refId: "a" }, { type: "package", refId: "b" }, { type: "service", name: "x" }]);
  assert.deepEqual(ids, { test: ["a"], package: ["b"], visit: [] });
});

test("serializeInvoice: ObjectId→string, লক/অভ্যন্তরীণ ফিল্ড বাদ", () => {
  const oid = (s) => ({ toString: () => s });
  const out = serializeInvoice({
    _id: oid("inv1"), __v: 0, clinicId: oid("c1"), opLockToken: "t", opLockUntil: new Date(), idempotencyKey: "k",
    patientId: oid("p1"), appointmentId: null, invoiceNo: "X-1",
    items: [{ type: "package", refId: oid("r1"), name: "P", qty: 1, unitPrice: 1, amount: 1, tests: [{ testId: oid("t1"), code: "C", name: "N" }] }],
    discount: { percent: 5, amount: 10, doctorId: oid("d1"), doctorName: "ডাঃ", approvedBy: null },
    referrer: { referrerId: oid("r9"), name: "R", type: "agent" },
  });
  assert.equal(out.id, "inv1");
  assert.equal(out.patientId, "p1");
  assert.equal(out.appointmentId, null);
  assert.equal(out.items[0].refId, "r1");
  assert.equal(out.items[0].tests[0].testId, "t1");
  assert.equal(out.discount.doctorId, "d1");
  assert.equal(out.referrer.referrerId, "r9");
  for (const k of ["clinicId", "opLockToken", "opLockUntil", "idempotencyKey", "_id", "__v"]) assert.equal(k in out, false, k);
  assert.equal(serializeInvoice({ _id: oid("x"), referrer: null }).referrer, null);
});
