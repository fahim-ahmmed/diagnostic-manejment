import test from "node:test";
import assert from "node:assert/strict";
import {
  buildIncomeExpense, buildProfitLoss, buildDueList, buildReferrerPayables,
  incomeExpenseCsv, profitLossCsv, dueListCsv, payablesCsv, commissionsCsv, expensesCsv, doctorDiscountsCsv,
} from "../../src/lib/accounts/reports.js";
import { normalizeCategories, DEFAULT_EXPENSE_CATEGORIES } from "../../src/lib/accounts/categories.js";
import { parseCSV } from "../../src/lib/csv.js";

const P = (date, type, amount, method = "cash") => ({ date, type, amount, method });
const payments = [
  P("2026-12-01", "payment", 100000), P("2026-12-01", "payment", 50000, "bkash"), P("2026-12-01", "refund", 10000),
  P("2026-12-02", "payment", 70000), P("2027-01-03", "payment", 20000),
];
const expenses = [
  { date: "2026-12-01", category: "ভাড়া", amount: 30000 },
  { date: "2026-12-02", category: "বেতন", amount: 90000 },
  { date: "2026-12-02", category: "ভাড়া", amount: 5000 },
];
const payouts = [{ date: "2026-12-02", amount: 12000 }];

test("আয়-ব্যয় মাসিক: নিট আয়, খরচ, কমিশন পেআউট, লাভ", () => {
  const r = buildIncomeExpense({ payments, expenses, payouts, granularity: "monthly" });
  assert.deepEqual(r.rows.map((x) => x.key), ["2026-12", "2027-01"]);
  const dec = r.rows[0];
  assert.equal(dec.received, 220000);
  assert.equal(dec.refunds, 10000);
  assert.equal(dec.income, 210000);
  assert.equal(dec.expense, 125000);
  assert.equal(dec.commissionPaid, 12000);
  assert.equal(dec.totalOut, 137000);
  assert.equal(dec.profit, 73000);
  assert.equal(r.rows[1].profit, 20000);
  assert.equal(r.totals.profit, 93000);
  assert.equal(r.totals.income, 230000);
});

test("আয়-ব্যয় বার্ষিক ও দৈনিক (ফাঁকা দিনসহ)", () => {
  const y = buildIncomeExpense({ payments, expenses, payouts, granularity: "yearly" });
  assert.deepEqual(y.rows.map((x) => x.key), ["2026", "2027"]);
  const d = buildIncomeExpense({ payments, expenses, payouts, granularity: "daily", from: "2026-12-01", to: "2026-12-04" });
  assert.deepEqual(d.rows.map((x) => x.key), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
  assert.equal(d.rows[2].profit, 0);
  assert.equal(d.rows[1].profit, 70000 - 95000 - 12000); // ঋণাত্মক লাভ (লোকসান) ঠিক থাকে
});

test("DB-গ্রুপ করা সারিও চলে (একই amount ফিল্ড)", () => {
  const grouped = [{ date: "2026-12-01", type: "payment", method: "cash", amount: 300000, count: 4 }];
  assert.equal(buildIncomeExpense({ payments: grouped, granularity: "monthly" }).totals.income, 300000);
});

test("লাভ-ক্ষতি: পদ্ধতি/ক্যাটাগরি ভাগ, মুনাফা", () => {
  const pl = buildProfitLoss({ payments: payments.slice(0, 4), expenses, payouts });
  assert.equal(pl.income.received, 220000);
  assert.equal(pl.income.refunds, 10000);
  assert.equal(pl.income.net, 210000);
  assert.deepEqual(pl.income.byMethod.cash, { received: 170000, refunds: 10000, net: 160000 });
  assert.equal(pl.income.byMethod.bkash.net, 50000);
  assert.deepEqual(pl.expenses.byCategory, { ভাড়া: 35000, বেতন: 90000 });
  assert.equal(pl.expenses.total, 125000);
  assert.equal(pl.commissionPaid, 12000);
  assert.equal(pl.profit, 210000 - 125000 - 12000);
});

test("বকেয়া তালিকা: বাতিল/শূন্য বকেয়া বাদ, বড় আগে, বয়স দিনে (ঢাকার তারিখে)", () => {
  const mk = (id, due, extra = {}) => ({ _id: id, invoiceNo: `F-${id}`, total: due + 100, paid: 100, due, status: "active", patient: { name: "রোগী", phone: "017" }, createdAt: new Date("2026-12-01T17:59:00Z"), ...extra });
  const d = buildDueList([mk("a", 500), mk("b", 9000), mk("c", 0), mk("d", 700, { status: "cancelled" })], "2026-12-05");
  assert.deepEqual(d.rows.map((r) => r.id), ["b", "a"]);
  assert.equal(d.totalDue, 9500);
  assert.equal(d.rows[0].date, "2026-12-01"); // UTC 17:59 = ঢাকা 23:59, একই দিন
  assert.equal(d.rows[0].ageDays, 4);
  const late = buildDueList([mk("z", 1, { createdAt: new Date("2026-12-01T18:00:00Z") })], "2026-12-05");
  assert.equal(late.rows[0].date, "2026-12-02"); // UTC 18:00 = ঢাকার পরের দিন
});

test("রেফারার payable: বকেয়া কমিশন − pending recovery; void/paid বাদ", () => {
  const referrers = [{ _id: "r1", name: "ডা. এক", type: "doctor", doctorId: "d1" }, { _id: "r2", name: "এজেন্ট", type: "agent" }, { _id: "r3", name: "কেউ না", type: "agent" }];
  const commissions = [
    { _id: "c1", referrerId: "r1", status: "due", amount: 5000, adjustment: 0, recoveries: [] },
    { _id: "c2", referrerId: "r1", status: "void", amount: 9999, recoveries: [] },
    { _id: "c3", referrerId: "r1", status: "paid", amount: 4000, paidAmount: 4000, recoveries: [] },
    { _id: "c4", referrerId: "r2", status: "due", amount: 8000, adjustment: -1000, recoveries: [{ _id: "x", kind: "discount_doctor", doctorId: "d1", amount: 1500, status: "pending" }] },
  ];
  const p = buildReferrerPayables({ commissions, referrers });
  const byId = Object.fromEntries(p.rows.map((r) => [r.referrerId, r]));
  assert.equal(byId.r1.dueCommission, 5000);
  assert.equal(byId.r1.recoveries, 1500); // r2 এর ইনভয়েসে ডা. এক এর ডিসকাউন্ট কর্তন
  assert.equal(byId.r1.netPayable, 3500);
  assert.equal(byId.r2.dueCommission, 7000);
  assert.equal(byId.r2.netPayable, 7000);
  assert.ok(!byId.r3);
  assert.equal(p.totalNetPayable, 10500);
});

test("CSV: হেডার, মোট সারি, ঋণাত্মক লাভ ঠিক ফরম্যাটে (-12.5)", () => {
  const r = buildIncomeExpense({ payments: [P("2026-12-02", "payment", 70000)], expenses: [{ date: "2026-12-02", category: "ভাড়া", amount: 82500 }], granularity: "daily", from: "2026-12-02", to: "2026-12-02" });
  const rows = parseCSV(incomeExpenseCsv(r));
  assert.equal(rows[0][0], "সময়");
  assert.deepEqual(rows[1], ["2026-12-02", "700", "0", "700", "825", "0", "825", "-125"]);
  assert.equal(rows[2][0], "মোট");
  assert.equal(parseCSV(profitLossCsv(buildProfitLoss({ payments: [P("d", "payment", 100)], expenses: [{ category: "x", amount: 250 }] })))[0][0], "বিবরণ");
});

test("CSV: ফর্মুলা-ইনজেকশন প্রতিরোধ ও কমা/কোটেশন", () => {
  const csv = expensesCsv([{ date: "2026-12-01", category: "অন্যান্য", amount: 1000, method: "cash", note: '=HYPERLINK("x"),"hi"', createdByName: "এ" }]);
  const rows = parseCSV(csv);
  assert.equal(rows[1][4], `'=HYPERLINK("x"),"hi"`);
});

test("অন্যান্য CSV বিল্ডার ক্র্যাশ করে না", () => {
  assert.ok(dueListCsv(buildDueList([], "2026-12-05")).includes("মোট বকেয়া"));
  assert.ok(payablesCsv({ rows: [], totalNetPayable: 0 }).includes("মোট"));
  assert.ok(commissionsCsv([{ date: "d", invoiceNo: "n", referrerName: "r", base: 1, grossAmount: 1, discountDeduction: 0, amount: 1, status: "due" }]).includes("due"));
  assert.ok(doctorDiscountsCsv({ rows: [], invoiceCount: 0, totalDiscount: 0 }).includes("মোট"));
});

test("খরচের ক্যাটাগরি: ট্রিম, ডুপ্লিকেট (ছোট-বড় হাত) বাদ, ফাঁকা হলে ডিফল্ট", () => {
  assert.deepEqual(normalizeCategories(["  বেতন ", "বেতন", "", "Rent", "rent", 5]), ["বেতন", "Rent", "5"]);
  assert.deepEqual(normalizeCategories([]), DEFAULT_EXPENSE_CATEGORIES);
  assert.deepEqual(normalizeCategories(undefined), DEFAULT_EXPENSE_CATEGORIES);
  assert.equal(normalizeCategories(Array.from({ length: 50 }, (_, i) => `c${i}`)).length, 30);
});
