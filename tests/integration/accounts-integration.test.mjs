// ফেজ ৫ হিসাব ইন্টিগ্রেশন (আসল MongoDB): ক্যাশ ক্লোজিং লক, ঢাকার দিনের সীমা, রিকনসিলিয়েশন, টেন্যান্ট আইসোলেশন।
import test from "node:test";
import assert from "node:assert/strict";
import { makeInvoice, makePayment, item } from "../fixtures/referral-billing-fixtures.mjs";

const uri = process.env.MONGODB_URI_TEST;
const skip = !uri && "MONGODB_URI_TEST সেট করা নেই";

async function boot() {
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = `acc_test_${Date.now()}`;
  const mongoose = (await import("mongoose")).default;
  const { connectDB } = await import("../../src/lib/db/connect.js");
  await connectDB();
  const ClinicModel = (await import("../../src/lib/models/Clinic.js")).default;
  for (const f of ["CashClosing", "Reconciliation", "Expense"]) await (await import(`../../src/lib/models/${f}.js`)).default.init();
  return {
    mongoose, Clinic: ClinicModel,
    acc: await import("../../src/lib/accounts/service.js"),
    rec: await import("../../src/lib/accounts/reconciliation-service.js"),
    access: await import("../../src/lib/accounts/invoice-access.js"),
    dates: await import("../../src/lib/accounts/dates.js"),
  };
}

test("হিসাব: ক্যাশ ক্লোজিং/লক/রিকনসিলিয়েশন (real MongoDB)", { skip }, async (t) => {
  const m = await boot();
  const mk = async (slug, modules, role = "clinic_admin", userId = "u-admin") => {
    const c = await m.Clinic.create({ name: slug, slug, modules });
    return { clinicId: String(c._id), clinic: { id: String(c._id), modules }, user: { id: userId, name: userId }, role };
  };
  const A = await mk(`a-${Date.now()}`, { accounts: true, referral: true, billing: true });
  const B = await mk(`b-${Date.now()}`, { accounts: true });
  const oid = (s) => new m.mongoose.Types.ObjectId(s);
  const today = m.dates.todayDhaka();

  const putInvoice = async (ctx, opts) => {
    const inv = makeInvoice(opts);
    await m.mongoose.connection.collection("invoices").insertOne({ ...inv, _id: oid(inv._id), clinicId: oid(ctx.clinicId), patientId: oid(inv.patientId) });
    return inv;
  };
  const putPayment = async (ctx, p) => {
    await m.mongoose.connection.collection("payments").insertOne({ ...p, _id: oid(p._id), invoiceId: oid(p.invoiceId), clinicId: oid(ctx.clinicId) });
  };

  try {
    await t.test("ঢাকার মধ্যরাত: createdAt UTC 17:59:59.999 আগের দিনে, 18:00:00 নতুন দিনে", async () => {
      const a = await putInvoice(A, { items: [item({ unitPrice: 100 })], createdAt: new Date("2026-12-04T17:59:59.999Z") });
      const b = await putInvoice(A, { items: [item({ unitPrice: 100 })], createdAt: new Date("2026-12-04T18:00:00.000Z") });
      const d4 = (await m.access.getInvoicesCreatedOn(A.clinicId, "2026-12-04")).map((x) => String(x._id));
      const d5 = (await m.access.getInvoicesCreatedOn(A.clinicId, "2026-12-05")).map((x) => String(x._id));
      assert.deepEqual(d4, [a._id]);
      assert.deepEqual(d5, [b._id]);
      const range = await m.access.getInvoicesCreatedBetween(A.clinicId, "2026-12-04", "2026-12-05");
      assert.equal(range.length, 2);
      assert.equal((await m.access.getInvoicesCreatedOn(B.clinicId, "2026-12-04")).length, 0, "অন্য ক্লিনিকে নেই");
    });

    await t.test("ক্যাশ ক্লোজিং: প্রত্যাশিত নগদ, পার্থক্যে কারণ আবশ্যক, দ্বিতীয়বার বন্ধ হয় না", async () => {
      const inv = await putInvoice(A, { items: [item({ unitPrice: 100000 })], paid: 70000, createdAt: new Date() });
      await putPayment(A, makePayment({ invoiceId: inv._id, amount: 80000, date: today, receivedBy: "u-cash", receivedByName: "ক্যাশিয়ার" }));
      await putPayment(A, makePayment({ invoiceId: inv._id, type: "refund", amount: 10000, date: today, receivedBy: "u-cash", receivedByName: "ক্যাশিয়ার" }));
      await putPayment(A, makePayment({ invoiceId: inv._id, amount: 5000, method: "bkash", date: today, receivedBy: "u-cash" }));

      const day = await m.acc.getCashDay(A.clinicId, today);
      assert.equal(day.rows.length, 1);
      assert.equal(day.rows[0].expected, 70000);
      assert.equal((await m.acc.getCashDay(B.clinicId, today)).rows.length, 0, "টেন্যান্ট আলাদা");

      const cashier = { ...A, role: "cashier", user: { id: "u-cash", name: "ক্যাশিয়ার" } };
      const other = { ...A, role: "cashier", user: { id: "u-other", name: "অন্য" } };
      await assert.rejects(() => m.acc.closeCash(other, { date: today, counterId: "u-cash", counted: 70000, note: "" }), (e) => e.status === 403);
      await assert.rejects(() => m.acc.closeCash(cashier, { date: today, counterId: "u-cash", counted: 69000, note: "" }), (e) => e.code === "note_required");

      const closed = await m.acc.closeCash(cashier, { date: today, counterId: "u-cash", counted: 69000, note: "১০ টাকার ছেঁড়া নোট" });
      assert.equal(closed.expected, 70000);
      assert.equal(closed.difference, -1000);
      assert.equal(closed.status, "closed");
      await assert.rejects(() => m.acc.closeCash(cashier, { date: today, counterId: "u-cash", counted: 70000, note: "" }), (e) => e.code === "already_closed");
    });

    await t.test("দিন লক: ক্লোজের পরে খরচ যোগ/মোছা বন্ধ; অ্যাডমিন কারণসহ খুললে চলে", async () => {
      await assert.rejects(() => m.acc.createExpense(A, { category: "ভাড়া", amount: 5000, method: "cash", date: today, note: "" }), (e) => e.code === "day_closed");
      const yesterday = m.dates.addDays(today, -1);
      const ok = await m.acc.createExpense(A, { category: "ভাড়া", amount: 5000, method: "cash", date: yesterday, note: "" });
      assert.equal(ok.amount, 5000);

      const closing = (await m.acc.listClosings(A.clinicId)).find((c) => c.status === "closed");
      await assert.rejects(() => m.acc.reopenCash(A, String(closing._id), "x"), (e) => e.status === 400 && e.code === "reason_required");
      assert.equal((await m.acc.listClosings(A.clinicId)).find((c) => String(c._id) === String(closing._id)).status, "closed", "কারণ ছাড়া খোলেনি");
      const reopened = await m.acc.reopenCash(A, String(closing._id), "ভুল গণনা, আবার গুনব");
      assert.equal(reopened.status, "reopened");
      assert.equal(reopened.history.at(-1).action, "reopen");
      await assert.rejects(() => m.acc.reopenCash(A, String(closing._id), "আবার খোলার চেষ্টা"), (e) => e.code === "not_closed");

      const e2 = await m.acc.createExpense(A, { category: "বেতন", amount: 9000, method: "cash", date: today, note: "" });
      assert.equal(e2.date, today);
      await assert.rejects(() => m.acc.createExpense(A, { category: "অজানা", amount: 1, method: "cash", date: today, note: "" }), (e) => e.code === "invalid_category");
      // B ক্লিনিক A এর খরচ দেখে না/মোছে না
      assert.equal((await m.acc.listExpenses(B.clinicId, {})).total, 0);
      await assert.rejects(() => m.acc.deleteExpense(B, String(e2._id)), (e) => e.status === 404);
    });

    await t.test("রিকনসিলিয়েশন: অমিল → কারণ আবশ্যক → resolved; একই অমিলে resolved থাকে; ঠিক করলে ok", async () => {
      const bad = await putInvoice(A, { items: [item({ unitPrice: 50000 })], paid: 0, createdAt: new Date("2026-12-03T06:00:00Z") });
      // paid=0 কিন্তু পেমেন্ট আছে → অমিল
      await putPayment(A, makePayment({ invoiceId: bad._id, amount: 20000, date: "2026-12-03", receivedBy: "u-x" }));
      const r1 = await m.rec.runReconciliation(A, { date: "2026-12-03" });
      assert.equal(r1.status, "mismatch");
      assert.equal(r1.checks.find((c) => c.name === "invoice_balance").ok, false);

      await assert.rejects(() => m.rec.saveReconciliationReason(A, String(r1._id), "  "), (e) => e.code === "reason_required");
      const r2 = await m.rec.saveReconciliationReason(A, String(r1._id), "ফেজ ৪ এর বিলম্বিত আপডেট, ঠিক করা হবে");
      assert.equal(r2.status, "resolved");

      const r3 = await m.rec.runReconciliation(A, { date: "2026-12-03" });
      assert.equal(r3.status, "resolved", "একই অমিলে কারণ বহাল");
      assert.equal(String(r3._id), String(r1._id), "দিন প্রতি একটাই রেকর্ড");

      await m.mongoose.connection.collection("invoices").updateOne({ _id: oid(bad._id) }, { $set: { paid: 20000, due: 30000 } });
      const r4 = await m.rec.runReconciliation(A, { date: "2026-12-03" });
      assert.equal(r4.status, "ok");
      assert.equal(r4.reason, "");

      await assert.rejects(() => m.rec.saveReconciliationReason(A, String(r4._id), "কোনো অমিল নেই তবু"), (e) => e.code === "no_mismatch");
      assert.equal((await m.rec.listReconciliations(B.clinicId)).length, 0, "টেন্যান্ট আলাদা");
      await assert.rejects(() => m.rec.runReconciliation(A, { date: "2999-01-01" }), (e) => e.code === "future_date");
    });

    await t.test("রিপোর্ট: আয়-ব্যয় DB-গ্রুপ থেকে, লাভ-ক্ষতি, টেন্যান্ট আলাদা", async () => {
      const r = await m.acc.loadIncomeExpense(A.clinicId, { from: "2026-12-01", to: "2026-12-31", granularity: "monthly" });
      assert.ok(r.totals.received >= 20000);
      const none = await m.acc.loadIncomeExpense(B.clinicId, { from: "2026-12-01", to: "2026-12-31", granularity: "monthly" });
      assert.equal(none.totals.received, 0);
      const pl = await m.acc.loadProfitLoss(A.clinicId, { from: today, to: today });
      // আজ: নগদ 80000 − রিফান্ড 10000 + বিকাশ 5000 = 75000; খরচ আজ 9000 (গতকালেরটা বাইরে)
      assert.equal(pl.income.net, 75000);
      assert.equal(pl.expenses.total, 9000);
      assert.equal(pl.commissionPaid, 0);
      assert.equal(pl.profit, 66000);
    });
  } finally {
    await m.mongoose.connection.dropDatabase();
    await m.mongoose.disconnect();
  }
});
