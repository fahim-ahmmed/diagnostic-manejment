// ইনভয়েস আইটেম তৈরির pure ফাংশন: দাম সবসময় ডাটাবেসের ডকুমেন্ট থেকে (ক্লায়েন্টের দাম নয়)।
import { MAX_QTY } from "./constants.js";

const id = (v) => (v === undefined || v === null ? "" : String(v));

function qtyOf(q) {
  const n = q === undefined || q === null ? 1 : q;
  if (!Number.isSafeInteger(n) || n < 1 || n > MAX_QTY) return null;
  return n;
}

export function testRef(t) {
  return { testId: id(t._id ?? t.id), code: t.code, name: t.name };
}

export function buildTestItem(test, qty) {
  return {
    type: "test",
    refId: id(test._id ?? test.id),
    code: test.code,
    name: test.name,
    qty: qtyOf(qty) ?? 1,
    unitPrice: test.price,
    tests: [testRef(test)],
  };
}

/** প্যাকেজ নিজের দামে বিক্রি হয়; ভেতরের টেস্টগুলো tests[] এ খুলে রাখা হয় (ল্যাব অর্ডারের জন্য) */
export function buildPackageItem(pkg, testDocs, qty) {
  const byId = new Map(testDocs.map((t) => [id(t._id ?? t.id), t]));
  const tests = (pkg.testIds || []).map((tid) => byId.get(id(tid))).filter(Boolean).map(testRef);
  return {
    type: "package",
    refId: id(pkg._id ?? pkg.id),
    code: "",
    name: pkg.name,
    qty: qtyOf(qty) ?? 1,
    unitPrice: pkg.price,
    tests,
  };
}

/** ভিজিট আইটেম: fee = অ্যাপয়েন্টমেন্টের বুক করা ফি অথবা ডাক্তারের visitFee (দুটোই DB থেকে) */
export function buildVisitItem(doctor, fee) {
  return {
    type: "visit",
    refId: id(doctor._id ?? doctor.id),
    code: "VISIT",
    name: "ডাক্তার ভিজিট",
    doctorName: doctor.name,
    qty: 1,
    unitPrice: fee,
    tests: [],
  };
}

/** service আইটেম (ভর্তি/বেড ইত্যাদি): নাম ও দাম কলারের দেওয়া */
export function buildServiceItem({ name, unitPrice, qty, refId }) {
  return {
    type: "service",
    refId: refId ? id(refId) : "",
    code: "",
    name: String(name ?? "").trim(),
    qty: qtyOf(qty) ?? 1,
    unitPrice,
    tests: [],
  };
}

export function isValidItemQty(q) {
  return qtyOf(q) !== null;
}

/** এক ধরনের আইটেমের ইনপুট আইডি-গুলো আলাদা করে (একসাথে DB থেকে আনার জন্য) */
export function collectRefIds(items) {
  const out = { test: new Set(), package: new Set(), visit: new Set() };
  for (const it of items) if (out[it.type] && it.refId) out[it.type].add(String(it.refId));
  return { test: [...out.test], package: [...out.package], visit: [...out.visit] };
}
