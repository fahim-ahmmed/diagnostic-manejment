import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCommission, resolveItemRule, normalizeCommissionSettings, normalizeRule, discountShareAmount,
  COMMISSION_DEFAULTS, PACKAGE_CATEGORY, VISIT_CATEGORY,
} from "../../src/lib/referral/commission.js";

// সাধারণ ইনভয়েস: A (প্যাথলজি) 60000 + B (ইমেজিং) 40000 = 100000 পয়সা; ডিসকাউন্ট 20% = 20000
const items = [
  { type: "test", refId: "tA", name: "A", category: "প্যাথলজি", qty: 1, unitPrice: 60000, amount: 60000 },
  { type: "test", refId: "tB", name: "B", category: "ইমেজিং", qty: 1, unitPrice: 40000, amount: 40000 },
];
const discount = { percent: 20, amount: 20000, doctorId: "d1", doctorName: "ডা. এক" };
const rule = { defaultPercent: 10, byCategory: [{ category: "ইমেজিং", percent: 25 }], byTest: [], flat: [] };

test("ডিফল্ট সেটিংস চুক্তি অনুযায়ী", () => {
  assert.deepEqual({ ...COMMISSION_DEFAULTS }, { commissionOn: "net", discountBorneBy: "clinic", doctorSharePercent: 50 });
  assert.deepEqual(normalizeCommissionSettings({}), { commissionOn: "net", discountBorneBy: "clinic", doctorSharePercent: 50 });
  assert.deepEqual(normalizeCommissionSettings({ commissionOn: "x", discountBorneBy: "y", doctorSharePercent: 500 }), { commissionOn: "net", discountBorneBy: "clinic", doctorSharePercent: 100 });
});

test("গোল্ডেন: gross, ক্লিনিক বহন করে → A 10%×60000=6000, B 25%×40000=10000", () => {
  const r = computeCommission({ items, discount, rule, settings: { commissionOn: "gross", discountBorneBy: "clinic" } });
  assert.equal(r.base, 100000);
  assert.equal(r.grossAmount, 16000);
  assert.equal(r.amount, 16000);
  assert.equal(r.discountShare, 0);
  assert.equal(r.doctorDeduction, null);
  assert.deepEqual(r.items.map((x) => x.commission), [6000, 10000]);
});

test("গোল্ডেন: net, ক্লিনিক বহন করে → ডিসকাউন্ট 12000/8000 বণ্টন, বেস 48000/32000 → 4800+8000", () => {
  const r = computeCommission({ items, discount, rule, settings: { commissionOn: "net", discountBorneBy: "clinic" } });
  assert.deepEqual(r.items.map((x) => x.allocatedDiscount), [12000, 8000]);
  assert.deepEqual(r.items.map((x) => x.base), [48000, 32000]);
  assert.equal(r.base, 80000);
  assert.equal(r.grossAmount, 12800);
  assert.equal(r.amount, 12800);
});

test("গোল্ডেন: net + shared 50%, রেফারার নিজেই ডিসকাউন্ট-ডাক্তার → 12800 − 10000 = 2800", () => {
  const r = computeCommission({
    items, discount, rule,
    settings: { commissionOn: "net", discountBorneBy: "shared", doctorSharePercent: 50 },
    referrer: { doctorId: "d1" },
  });
  assert.equal(r.discountShare, 10000);
  assert.equal(r.discountDeduction, 10000);
  assert.equal(r.doctorDeduction, null);
  assert.equal(r.amount, 2800);
});

test("গোল্ডেন: gross + doctor 100%, রেফারার ভিন্ন (এজেন্ট) → রেফারারের কমিশন অক্ষত, ডাক্তারের কর্তন আলাদা", () => {
  const r = computeCommission({
    items, discount, rule,
    settings: { commissionOn: "gross", discountBorneBy: "doctor" },
    referrer: { doctorId: "" },
  });
  assert.equal(r.amount, 16000);
  assert.equal(r.discountDeduction, 0);
  assert.deepEqual(r.doctorDeduction, { doctorId: "d1", doctorName: "ডা. এক", amount: 20000 });
  assert.equal(r.discountShare, 20000);
});

test("রেফারার অন্য ডাক্তার হলেও (doctorId ভিন্ন) কর্তন ডিসকাউন্ট-ডাক্তারের নামে", () => {
  const r = computeCommission({ items, discount, rule, settings: { commissionOn: "gross", discountBorneBy: "shared", doctorSharePercent: 30 }, referrer: { doctorId: "d2" } });
  assert.equal(r.discountDeduction, 0);
  assert.equal(r.doctorDeduction.doctorId, "d1");
  assert.equal(r.doctorDeduction.amount, 6000); // 30% × 20000
});

test("কর্তন কমিশনের চেয়ে বেশি হলে amount ঋণাত্মক (লুকানো হয় না)", () => {
  const r = computeCommission({
    items, discount, rule: { defaultPercent: 1 },
    settings: { commissionOn: "gross", discountBorneBy: "doctor" }, referrer: { doctorId: "d1" },
  });
  assert.equal(r.grossAmount, 1000);
  assert.equal(r.amount, 1000 - 20000);
});

test("ডিসকাউন্ট-ডাক্তার না থাকলে ডাক্তার-অংশ ০ + সতর্কতা", () => {
  const r = computeCommission({ items, discount: { percent: 20, amount: 20000 }, rule, settings: { discountBorneBy: "doctor" }, referrer: { doctorId: "d1" } });
  assert.equal(r.discountShare, 0);
  assert.equal(r.doctorDeduction, null);
  assert.deepEqual(r.warnings, ["discount_doctor_missing"]);
});

test("অগ্রাধিকার: flat > byTest > byCategory > default; স্পষ্ট 0% ডিফল্টে পড়ে না", () => {
  const rl = normalizeRule({
    defaultPercent: 10,
    byCategory: [{ category: "ইমেজিং", percent: 0 }, { category: "প্যাথলজি", percent: 15 }],
    byTest: [{ testId: "tB", percent: 30 }, { testId: "tF", percent: 40 }],
    flat: [{ testId: "tF", amount: 5000 }],
  });
  assert.deepEqual(resolveItemRule({ type: "test", refId: "tF", category: "প্যাথলজি" }, rl), { kind: "flat", flat: 5000, percent: 0 });
  assert.deepEqual(resolveItemRule({ type: "test", refId: "tB", category: "ইমেজিং" }, rl), { kind: "byTest", percent: 30 });
  assert.deepEqual(resolveItemRule({ type: "test", refId: "x", category: "ইমেজিং" }, rl), { kind: "byCategory", percent: 0 });
  assert.deepEqual(resolveItemRule({ type: "test", refId: "x", category: "প্যাথলজি" }, rl), { kind: "byCategory", percent: 15 });
  assert.deepEqual(resolveItemRule({ type: "test", refId: "x", category: "অন্য" }, rl), { kind: "default", percent: 10 });
  assert.deepEqual(resolveItemRule({ type: "test", refId: "x" }, normalizeRule({})), { kind: "none", percent: 0 });
});

test("গোল্ডেন: flat + byTest মিশ্র, gross → A flat 5000, B 30%×40000=12000 = 17000", () => {
  const r = computeCommission({
    items, discount,
    rule: { defaultPercent: 10, flat: [{ testId: "tA", amount: 5000 }], byTest: [{ testId: "tB", percent: 30 }] },
    settings: { commissionOn: "gross" },
  });
  assert.equal(r.grossAmount, 17000);
  assert.deepEqual(r.items.map((x) => x.rule), ["flat", "byTest"]);
});

test("flat কমিশন পরিমাণ (qty) দিয়ে গুণ হয় এবং ডিসকাউন্টে বদলায় না", () => {
  const r = computeCommission({
    items: [{ type: "test", refId: "tA", qty: 3, unitPrice: 1000, amount: 3000 }],
    discount: { percent: 50, amount: 1500, doctorId: "d1" },
    rule: { flat: [{ testId: "tA", amount: 200 }] },
    settings: { commissionOn: "net" },
  });
  assert.equal(r.grossAmount, 600);
});

test("প্যাকেজ/ভিজিট/সার্ভিস ছদ্ম-ক্যাটাগরি দিয়ে রুল ধরা যায় (ভিজিটে ০% দিলে কমিশন নেই)", () => {
  const r = computeCommission({
    items: [
      { type: "visit", refId: "v1", name: "ভিজিট", unitPrice: 50000, amount: 50000 },
      { type: "package", refId: "p1", name: "প্যাকেজ", unitPrice: 100000, amount: 100000 },
    ],
    rule: { defaultPercent: 10, byCategory: [{ category: VISIT_CATEGORY, percent: 0 }, { category: PACKAGE_CATEGORY, percent: 5 }] },
    settings: { commissionOn: "gross" },
  });
  assert.deepEqual(r.items.map((x) => x.commission), [0, 5000]);
});

test("রাউন্ডিং: প্রতি আইটেমে half-up (1005×5%=50.25→50, 1015×5%=50.75→51)", () => {
  const r = computeCommission({
    items: [{ type: "test", refId: "a", category: "X", amount: 1005 }, { type: "test", refId: "b", category: "X", amount: 1015 }],
    rule: { defaultPercent: 5 }, settings: { commissionOn: "gross" },
  });
  assert.deepEqual(r.items.map((x) => x.commission), [50, 51]);
  assert.equal(r.grossAmount, 101);
});

test("দশমিক শতাংশ: 7.25% × 33333 = 2416.64 → 2417; 2.5% × 10000 = 250", () => {
  const a = computeCommission({ items: [{ type: "test", refId: "a", amount: 33333 }], rule: { defaultPercent: 7.25 }, settings: { commissionOn: "gross" } });
  assert.equal(a.grossAmount, 2417);
  const b = computeCommission({ items: [{ type: "test", refId: "a", amount: 10000 }], rule: { defaultPercent: 2.5 }, settings: { commissionOn: "gross" } });
  assert.equal(b.grossAmount, 250);
});

test("net: বণ্টিত ডিসকাউন্টের যোগফল হুবহু ডিসকাউন্ট; বেস যোগফল = সাবটোটাল − ডিসকাউন্ট (333/333/334, 100)", () => {
  const r = computeCommission({
    items: [{ type: "test", refId: "a", category: "X", amount: 333 }, { type: "test", refId: "b", category: "X", amount: 333 }, { type: "test", refId: "c", category: "X", amount: 334 }],
    discount: { amount: 100, doctorId: "d" }, rule: { defaultPercent: 10 }, settings: { commissionOn: "net" },
  });
  assert.deepEqual(r.items.map((x) => x.allocatedDiscount), [33, 33, 34]);
  assert.equal(r.items.reduce((a, x) => a + x.allocatedDiscount, 0), r.discountAmount);
  assert.equal(r.base, 900);
  assert.equal(r.grossAmount, 90);
});

test("ডিসকাউন্ট amount না থাকলে percent থেকে (percentOf) হিসাব; সাবটোটালের বেশি হয় না", () => {
  const a = computeCommission({ items: [{ type: "test", refId: "a", amount: 45000 }], discount: { percent: 5, doctorId: "d" }, rule: { defaultPercent: 10 }, settings: { commissionOn: "net" } });
  assert.equal(a.discountAmount, 2250);
  assert.equal(a.base, 42750);
  const b = computeCommission({ items: [{ type: "test", refId: "a", amount: 1000 }], discount: { amount: 99999, doctorId: "d" }, rule: { defaultPercent: 10 }, settings: { commissionOn: "net" } });
  assert.equal(b.discountAmount, 1000);
  assert.equal(b.grossAmount, 0);
});

test("ডিসকাউন্ট ছাড়া gross ও net একই; খালি ইনভয়েস নিরাপদ", () => {
  const g = computeCommission({ items, rule, settings: { commissionOn: "gross" } });
  const n = computeCommission({ items, rule, settings: { commissionOn: "net" } });
  assert.equal(g.amount, n.amount);
  const e = computeCommission({ items: [], rule, settings: {} });
  assert.equal(e.amount, 0);
  assert.equal(e.subtotal, 0);
});

test("qty না দিলে/অবৈধ হলে ১; amount না থাকলে unitPrice×qty", () => {
  const r = computeCommission({ items: [{ type: "test", refId: "a", unitPrice: 700, qty: 2 }, { type: "test", refId: "b", unitPrice: 100, qty: 0 }], rule: { defaultPercent: 10 }, settings: { commissionOn: "gross" } });
  assert.deepEqual(r.items.map((x) => x.amount), [1400, 100]);
});

test("discountShareAmount: clinic 0, doctor 100%, shared শতাংশ (percentOf)", () => {
  assert.equal(discountShareAmount(1001, { discountBorneBy: "clinic" }), 0);
  assert.equal(discountShareAmount(1001, { discountBorneBy: "doctor" }), 1001);
  assert.equal(discountShareAmount(1001, { discountBorneBy: "shared", doctorSharePercent: 50 }), 501); // 500.5 → 501
  assert.equal(discountShareAmount(0, { discountBorneBy: "doctor" }), 0);
});

test("ইঞ্জিন ইনপুট বদলায় না এবং ফলাফল সবসময় পূর্ণসংখ্যা", () => {
  const frozen = JSON.parse(JSON.stringify({ items, discount, rule }));
  const r = computeCommission({ items, discount, rule, settings: { commissionOn: "net", discountBorneBy: "shared", doctorSharePercent: 33.33 }, referrer: { doctorId: "d1" } });
  assert.deepEqual(JSON.parse(JSON.stringify({ items, discount, rule })), frozen);
  for (const k of ["subtotal", "discountAmount", "base", "grossAmount", "discountShare", "discountDeduction", "amount"]) assert.ok(Number.isInteger(r[k]), k);
});
