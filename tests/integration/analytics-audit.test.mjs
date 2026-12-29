// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration`
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectDB } from "../../src/lib/db/connect.js";
import { scoped } from "../../src/lib/db/scoped.js";
import Clinic from "../../src/lib/models/Clinic.js";
import Patient from "../../src/lib/models/Patient.js";
import Appointment from "../../src/lib/models/Appointment.js";
import AuditLog from "../../src/lib/models/AuditLog.js";
import { InvoiceView, PaymentView } from "../../src/lib/analytics/sources.js";
import { getRangeReport, getTodaySummary } from "../../src/lib/analytics/service.js";
import { dhakaDateOf, dhakaDayStart } from "../../src/lib/analytics/bucket.js";
import { addDays, todayDhaka } from "../../src/lib/opd/dates.js";
import { writeAudit } from "../../src/lib/audit.js";
import { queryAudit } from "../../src/lib/audit-viewer/service.js";

const uri = process.env.MONGODB_URI_TEST;
const opts = { skip: !uri && "MONGODB_URI_TEST সেট করা নেই" };

async function withDb(fn) {
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = `analytics_phase7_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await connectDB();
  await Promise.all([Clinic.init(), Patient.init(), Appointment.init(), AuditLog.init()]);
  try {
    await fn();
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

let n = 0;
async function makeClinic() {
  n += 1;
  const c = await Clinic.create({ name: `Clinic ${n}`, slug: `a${n}-${Date.now()}`, modules: { analytics: true } });
  return String(c._id);
}

let seq = 0;
async function makePatient(clinicId, { daysAgo = 0 } = {}) {
  seq += 1;
  const p = await scoped(Patient, clinicId).create({ patientNo: `P-${seq}`, patientSeq: seq, name: `রোগী ${seq}`, age: 30, gender: "male", phone: "01712345678" });
  if (daysAgo) await Patient.collection.updateOne({ _id: p._id }, { $set: { createdAt: new Date(Date.now() - daysAgo * 86400000) } });
  return p;
}

let serial = 0;
function makeAppt(clinicId, patient, doctor, date, status = "seen", fee = 50000) {
  serial += 1;
  return scoped(Appointment, clinicId).create({
    doctorId: doctor.id, doctorName: doctor.name, patientId: patient._id, date, slotStart: "10:00", slotEnd: "10:30", serialNo: serial,
    status, fee, patientName: patient.name, patientNo: patient.patientNo, patientPhone: "01712345678",
  });
}

const doc1 = { id: new mongoose.Types.ObjectId(), name: "ডা. ফারহানা" };
const doc2 = { id: new mongoose.Types.ObjectId(), name: "ডা. করিম" };

test("অ্যানালিটিক্স: ক্লিনিক A এর হিসাবে B এর ডেটা মেশে না; ঢাকার দিনের সীমা; নিট আয়", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic();
    const B = await makeClinic();
    const D = todayDhaka();
    const Dprev = addDays(D, -1);

    const pOld = await makePatient(A, { daysAgo: 10 });
    const pNew = await makePatient(A);
    const pB = await makePatient(B);

    // সিরিয়াল: A তে doc1 এ ৩টি (১টি বাতিল), doc2 এ ১টি
    await makeAppt(A, pOld, doc1, D, "seen", 50000);
    await makeAppt(A, pNew, doc1, D, "arrived", 50000);
    await makeAppt(A, pNew, doc1, D, "cancelled", 50000);
    await makeAppt(A, pOld, doc2, Dprev, "booked", 70000);
    // B এর সিরিয়াল (A তে আসা চলবে না)
    await makeAppt(B, pB, doc1, D, "seen", 999999);

    // ইনভয়েস: D এর ঠিক শুরুর ১ সেকেন্ড পরে (UTC তে আগের দিন), এবং ১ সেকেন্ড আগে (আগের দিন)
    const startD = dhakaDayStart(D);
    const mkInv = (clinicId, createdAt, due, tests, status = "active") =>
      scoped(InvoiceView, clinicId).create({
        invoiceNo: `INV-${Math.random().toString(36).slice(2, 8)}`, patientId: pNew._id, status, due, createdAt,
        items: [{ type: "test", qty: 1, amount: 30000, tests }, { type: "visit", qty: 1, amount: 50000 }],
      });
    await mkInv(A, new Date(startD.getTime() + 1000), 20000, [{ code: "CBC", name: "CBC" }]);
    await mkInv(A, new Date(startD.getTime() + 2000), 0, [{ code: "CBC", name: "CBC" }]);
    await mkInv(A, new Date(startD.getTime() - 1000), 99999, [{ code: "ECG", name: "ECG" }]); // আগের দিন
    await mkInv(A, new Date(startD.getTime() + 3000), 77777, [{ code: "XR", name: "X-Ray" }], "cancelled"); // বাতিল, বাদ
    await mkInv(B, new Date(startD.getTime() + 1000), 555555, [{ code: "CBC", name: "CBC" }]);

    // পেমেন্ট (তারিখ ঢাকার স্ট্রিং)
    const pay = (clinicId, date, type, amount, method) => scoped(PaymentView, clinicId).create({ invoiceId: new mongoose.Types.ObjectId(), type, amount, method, date });
    await pay(A, D, "payment", 100000, "cash");
    await pay(A, D, "payment", 50000, "bkash");
    await pay(A, D, "refund", 20000, "cash");
    await pay(A, Dprev, "payment", 30000, "cash");
    await pay(B, D, "payment", 9999999, "cash");

    // আজকের কার্ড
    const today = await getTodaySummary(A);
    assert.equal(today.date, D);
    assert.equal(today.patients, 2, "A: pOld ও pNew (বাতিল সিরিয়াল ও B এর রোগী বাদ)");
    assert.equal(today.collection, 130000, "১০০০+৫০০−২০০ টাকা");
    assert.equal(today.dueToday, 20000, "শুধু আজকের সক্রিয় ইনভয়েসের বাকি");
    assert.equal(today.dueTotal, 20000 + 99999, "সব সক্রিয় ইনভয়েসের বাকি (বাতিল বাদ)");
    assert.equal(today.dueInvoices, 2);

    // শুধু আজকের রেঞ্জ: ঢাকার সীমা
    const one = await getRangeReport(A, D, D);
    assert.equal(one.totalIncome, 130000);
    assert.deepEqual(one.dailyIncome, [{ date: D, income: 130000 }]);
    assert.deepEqual(one.methods.map((m) => [m.method, m.total, m.count]), [["cash", 80000, 2], ["bkash", 50000, 1]]);
    assert.deepEqual(one.topTests.map((t) => [t.code, t.count]), [["CBC", 2]], "আগের দিনের ECG ও বাতিল XR বাদ");
    assert.equal(one.topTests[0].revenue, 60000);

    const byDoc = Object.fromEntries(one.doctors.map((d) => [d.name, d]));
    assert.equal(one.doctors.length, 1);
    assert.equal(byDoc["ডা. ফারহানা"].patients, 2);
    assert.equal(byDoc["ডা. ফারহানা"].appointments, 2, "বাতিল বাদ");
    assert.equal(byDoc["ডা. ফারহানা"].income, 100000, "seen+arrived এর ফি");

    // নতুন বনাম পুরনো (আজ): pNew নিবন্ধিত আজ => নতুন, pOld => পুরনো
    assert.deepEqual(one.newVsReturning, [{ date: D, new: 1, returning: 1 }]);

    // দুই দিনের রেঞ্জ
    const two = await getRangeReport(A, Dprev, D);
    assert.equal(two.totalIncome, 160000);
    assert.deepEqual(two.dailyIncome.map((d) => d.date), [Dprev, D]);
    assert.deepEqual(two.topTests.map((t) => [t.code, t.count]).sort(), [["CBC", 2], ["ECG", 1]]);
    assert.equal(two.doctors.length, 2);

    // B এর নিজের রিপোর্টে শুধু B
    const b = await getRangeReport(B, D, D);
    assert.equal(b.totalIncome, 9999999);
    assert.deepEqual(b.topTests.map((t) => [t.code, t.count]), [["CBC", 1]]);
    assert.equal((await getTodaySummary(B)).dueTotal, 555555);
  });
});

test("অ্যানালিটিক্স: ডেটা না থাকলেও শূন্যসহ পূর্ণ রেঞ্জ ফেরে", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic();
    const D = todayDhaka();
    const from = addDays(D, -6);
    const r = await getRangeReport(A, from, D);
    assert.equal(r.dailyIncome.length, 7);
    assert.ok(r.dailyIncome.every((d) => d.income === 0));
    assert.deepEqual(r.methods, []);
    assert.deepEqual(r.topTests, []);
    assert.deepEqual(r.doctors, []);
    assert.equal(r.newVsReturning.length, 7);
    const t = await getTodaySummary(A);
    assert.deepEqual([t.patients, t.collection, t.dueToday, t.dueTotal], [0, 0, 0, 0]);
    assert.equal(dhakaDateOf(new Date()), D);
  });
});

test("অডিট ভিউয়ার: ক্লিনিক আলাদা, ফিল্টার, পেজিনেশন, before/after ফেরে", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic();
    const B = await makeClinic();
    const ctxA = { clinicId: A, user: { id: "uA", name: "আলী" }, role: "clinic_admin" };
    const ctxA2 = { clinicId: A, user: { id: "uB", name: "বিথী" }, role: "cashier" };
    const ctxB = { clinicId: B, user: { id: "uZ", name: "জাহিদ" }, role: "clinic_admin" };

    await writeAudit(ctxA, { action: "invoice.cancel", entity: "invoice", entityId: "inv1", before: { status: "active" }, after: { status: "cancelled" }, note: "ভুল বিল" });
    await writeAudit(ctxA2, { action: "settings.update", entity: "settings:sms", before: { provider: "console" }, after: { provider: "greenweb" } });
    await writeAudit(ctxB, { action: "invoice.cancel", entity: "invoice", entityId: "invB" });

    const all = await queryAudit(A, {}, 1);
    assert.equal(all.total, 2, "B এর এন্ট্রি আসে না");
    assert.ok(all.rows.every((r) => r.userId !== "uZ"));

    const byEntity = await queryAudit(A, { entity: "invoice" }, 1);
    assert.deepEqual(byEntity.rows.map((r) => r.action), ["invoice.cancel"]);
    assert.deepEqual(byEntity.rows[0].before, { status: "active" });
    assert.deepEqual(byEntity.rows[0].after, { status: "cancelled" });
    assert.equal(byEntity.rows[0].note, "ভুল বিল");

    assert.equal((await queryAudit(A, { action: "settings." }, 1)).total, 1);
    assert.equal((await queryAudit(A, { user: "বিথী" }, 1)).total, 1);
    assert.equal((await queryAudit(A, { userId: "uA" }, 1)).total, 1);
    assert.equal((await queryAudit(A, { entityId: "inv1" }, 1)).total, 1);
    assert.equal((await queryAudit(A, { user: "জাহিদ" }, 1)).total, 0, "অন্য ক্লিনিকের ইউজার নামেও পাওয়া যায় না");

    const D = todayDhaka();
    assert.equal((await queryAudit(A, { from: D, to: D }, 1)).total, 2);
    assert.equal((await queryAudit(A, { to: addDays(D, -1) }, 1)).total, 0);
    assert.equal((await queryAudit(A, { from: addDays(D, 1) }, 1)).total, 0);

    // পেজিনেশন: মোট ৩৭ => ৩০ + ৭
    for (let i = 0; i < 35; i++) await writeAudit(ctxA, { action: "patient.update", entity: "patient", entityId: `p${i}` });
    const p1 = await queryAudit(A, {}, 1);
    const p2 = await queryAudit(A, {}, 2);
    assert.equal(p1.total, 37);
    assert.equal(p1.pages, 2);
    assert.equal(p1.rows.length, 30);
    assert.equal(p2.rows.length, 7);
    assert.equal(new Set([...p1.rows, ...p2.rows].map((r) => r.id)).size, 37, "পাতায় পাতায় ডুপ্লিকেট নেই");
  });
});
