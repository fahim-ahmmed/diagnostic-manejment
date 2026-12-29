// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration` (আলাদা টেস্ট ডাটাবেস দিন; শেষে ডাটাবেস মুছে যায়)
// সার্ভিস নিজে connectDB() ব্যবহার করে, তাই এখানেও MONGODB_URI/MONGODB_DB সেট করে একই পথে কানেক্ট করা হয়।
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI_TEST;
const opts = { skip: !uri && "MONGODB_URI_TEST সেট করা নেই" };

let S; // সার্ভিস/মডেল ইমপোর্ট (কানেকশনের পরে)
const oid = () => new mongoose.Types.ObjectId();

before(async () => {
  if (!uri) return;
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = `billing_test_${Date.now()}`;
  const { connectDB } = await import("../../src/lib/db/connect.js");
  await connectDB();
  const imp = (p) => import(`../../src/lib/${p}`);
  S = {
    svc: await imp("billing/service.js"),
    print: await imp("billing/print-service.js"),
    queries: await imp("billing/queries.js"),
    reports: await imp("billing/report-service.js"),
    events: await imp("events/index.js"),
    scoped: (await imp("db/scoped.js")).scoped,
    M: {
      Invoice: (await imp("models/Invoice.js")).default,
      Payment: (await imp("models/Payment.js")).default,
      Adjustment: (await imp("models/Adjustment.js")).default,
      PrintLog: (await imp("models/PrintLog.js")).default,
      Counter: (await imp("models/Counter.js")).default,
      Patient: (await imp("models/Patient.js")).default,
      Doctor: (await imp("models/Doctor.js")).default,
      Test: (await imp("models/Test.js")).default,
      TestPackage: (await imp("models/TestPackage.js")).default,
      Clinic: (await imp("models/Clinic.js")).default,
    },
  };
  await Promise.all(Object.values(S.M).map((m) => m.init())); // unique ইনডেক্স নিশ্চিত
});

after(async () => {
  if (!uri) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ---- ফিক্সচার ----
async function makeClinic({ billing = true, referral = false } = {}) {
  const clinicId = String(oid());
  const s = (M) => S.scoped(M, clinicId);
  const patient = await s(S.M.Patient).create({ patientNo: "P-000001", patientSeq: 1, name: "রহিম", age: 40, gender: "male", phone: "01712345678" });
  const doctor = await s(S.M.Doctor).create({ name: "ডাঃ সালমা", visitFee: 80000, active: true });
  const inactiveDoctor = await s(S.M.Doctor).create({ name: "ডাঃ নিষ্ক্রিয়", visitFee: 50000, active: false });
  const cbc = await s(S.M.Test).create({ code: "CBC", name: "CBC", category: "Hematology", price: 45000, active: true });
  const fbs = await s(S.M.Test).create({ code: "FBS", name: "FBS", category: "Biochemistry", price: 20000, active: true });
  const off = await s(S.M.Test).create({ code: "OFF", name: "বন্ধ টেস্ট", category: "Other", price: 1000, active: false });
  const pkg = await s(S.M.TestPackage).create({ name: "চেকআপ", price: 50000, testIds: [cbc._id, fbs._id], active: true });
  const mk = (role = "clinic_admin", modules = { billing, referral }) => ({
    clinicId,
    role,
    clinic: { id: clinicId, modules, settings: { invoicePrefix: "FDC", taxPercent: 0 } },
    user: { id: String(oid()), name: `${role}-user`, role },
  });
  return { clinicId, patient, doctor, inactiveDoctor, cbc, fbs, off, pkg, ctx: mk, scoped: s };
}

const input = (f, extra = {}) => ({ patientId: String(f.patient._id), items: [{ type: "test", refId: String(f.cbc._id) }], ...extra });

// ---- ইনভয়েস তৈরি ----

test("createInvoice: দাম DB থেকে, প্যাকেজ খোলে, ভিজিট ফি, নম্বর ফরম্যাট, লক", opts, async () => {
  const f = await makeClinic();
  const inv = await S.svc.createInvoice(
    f.ctx(),
    {
      patientId: String(f.patient._id),
      items: [
        { type: "test", refId: String(f.cbc._id), unitPrice: 1 }, // ক্লায়েন্টের দাম উপেক্ষিত (স্কিমা বাইরে এলেও সার্ভিস DB দাম নেয়)
        { type: "package", refId: String(f.pkg._id) },
        { type: "visit", refId: String(f.doctor._id) },
        { type: "service", name: "ড্রেসিং", unitPrice: 30000, qty: 2 },
      ],
      payments: [{ amount: 100000, method: "cash" }, { amount: 20000, method: "bkash", txnRef: "TX1" }],
    }
  );
  assert.match(inv.invoiceNo, /^FDC-\d{4}-000001$/);
  assert.equal(inv.items[0].unitPrice, 45000);
  assert.equal(inv.items[1].unitPrice, 50000);
  assert.deepEqual(inv.items[1].tests.map((t) => t.code).sort(), ["CBC", "FBS"]);
  assert.equal(inv.items[2].unitPrice, 80000);
  assert.equal(inv.items[2].doctorName, "ডাঃ সালমা");
  assert.equal(inv.items[3].amount, 60000);
  assert.equal(inv.subtotal, 45000 + 50000 + 80000 + 60000);
  assert.equal(inv.total, 235000);
  assert.equal(inv.paid, 120000);
  assert.equal(inv.due, 115000);
  assert.equal(inv.locked, true);
  assert.equal(inv.status, "active");
  assert.equal(inv.templateVersion, 0);
  assert.equal(inv.opLockToken, undefined);
  const payments = await S.scoped(S.M.Payment, f.clinicId).find({ invoiceId: inv.id }).lean();
  assert.equal(payments.length, 2);
});

test("createInvoice: নিষ্ক্রিয় টেস্ট/ডাক্তার, অজানা রোগী, ভুল qty প্রত্যাখ্যান", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  await assert.rejects(S.svc.createInvoice(c, { ...input(f), items: [{ type: "test", refId: String(f.off._id) }] }), (e) => e.code === "test_inactive");
  await assert.rejects(S.svc.createInvoice(c, { ...input(f), items: [{ type: "visit", refId: String(f.inactiveDoctor._id) }] }), (e) => e.code === "doctor_inactive");
  await assert.rejects(S.svc.createInvoice(c, { ...input(f), patientId: String(oid()) }), (e) => e.code === "patient_not_found");
  await assert.rejects(S.svc.createInvoice(c, { ...input(f), items: [{ type: "test", refId: String(f.cbc._id), qty: 0 }] }), (e) => e.code === "invalid_qty");
  await assert.rejects(S.svc.createInvoice(c, { ...input(f), items: [] }), (e) => e.code === "no_items");
  await assert.rejects(S.svc.createInvoice(c, input(f, { payments: [{ amount: 45001, method: "cash" }] })), (e) => e.code === "overpayment");
  assert.equal(await S.scoped(S.M.Invoice, f.clinicId).countDocuments({}), 0, "ব্যর্থ চেষ্টায় কোনো ইনভয়েস/নম্বর লেখা হয়নি");
  assert.equal(await S.scoped(S.M.Counter, f.clinicId).countDocuments({}), 0, "নম্বরও খরচ হয়নি");
});

test("ইনভয়েস নম্বর: সমান্তরালে ২৫টি — ক্রমিক ও অনন্য", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const invs = await Promise.all(Array.from({ length: 25 }, () => S.svc.createInvoice(c, input(f))));
  const nos = invs.map((i) => i.invoiceNo);
  assert.equal(new Set(nos).size, 25);
  const seqs = invs.map((i) => i.invoiceSeq).sort((a, b) => a - b);
  assert.deepEqual(seqs, Array.from({ length: 25 }, (_, i) => i + 1));
  for (const n of nos) assert.match(n, /^FDC-\d{4}-\d{6}$/);
  // আরেক ক্লিনিকের নম্বর স্বাধীন
  const g = await makeClinic();
  const other = await S.svc.createInvoice(g.ctx(), input(g));
  assert.equal(other.invoiceSeq, 1);
});

test("idempotency: একই চাবিতে আবার তৈরি করলে একই ইনভয়েস, দ্বিতীয় নম্বর নয়", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const key = "create-key-0001";
  const [a, b] = await Promise.all([S.svc.createInvoice(c, input(f, { idempotencyKey: key })), S.svc.createInvoice(c, input(f, { idempotencyKey: key }))]);
  assert.equal(a.id, b.id);
  assert.equal(await S.scoped(S.M.Invoice, f.clinicId).countDocuments({}), 1);
  const c2 = await S.svc.createInvoice(c, input(f, { idempotencyKey: key }));
  assert.equal(c2.id, a.id);
});

// ---- ডিসকাউন্ট নীতি (সার্ভিস স্তরে) ----

test("ডিসকাউন্ট: ডাক্তার বাধ্যতামূলক; স্ন্যাপশট; সীমা; অনুমোদন; অনুমতি", opts, async () => {
  const f = await makeClinic();
  const doc = String(f.doctor._id);
  const cashier = f.ctx("cashier");
  const admin = f.ctx("clinic_admin");

  await assert.rejects(S.svc.createInvoice(cashier, input(f, { discountPercent: 5 })), (e) => e.code === "discount_doctor_required" && /[\u0980-\u09FF]/.test(e.message));
  await assert.rejects(S.svc.createInvoice(cashier, input(f, { discountPercent: 5, discountDoctorId: String(f.inactiveDoctor._id) })), (e) => e.code === "discount_doctor_invalid");
  await assert.rejects(S.svc.createInvoice(cashier, input(f, { discountPercent: 6, discountDoctorId: doc })), (e) => e.code === "discount_over_limit");
  await assert.rejects(S.svc.createInvoice(f.ctx("nurse"), input(f, { discountPercent: 1, discountDoctorId: doc })), (e) => e.code === "discount_not_allowed");

  const ok = await S.svc.createInvoice(cashier, input(f, { discountPercent: 5, discountDoctorId: doc, discountReason: "পরিচিত" }));
  assert.equal(ok.discount.percent, 5);
  assert.equal(ok.discount.amount, 2250); // ৪৫০০০ এর ৫%
  assert.equal(ok.discount.doctorId, doc);
  assert.equal(ok.discount.doctorName, "ডাঃ সালমা");
  assert.equal(ok.discount.approvedBy, null);
  assert.equal(ok.total, 42750);

  const big = await S.svc.createInvoice(admin, input(f, { discountPercent: 30, discountDoctorId: doc }));
  assert.equal(big.discount.approvedBy, admin.user.id);
  assert.equal(big.discount.approvedByName, admin.user.name);

  // ০% এ ডাক্তার লাগে না ও রেকর্ড হয় না
  const none = await S.svc.createInvoice(cashier, input(f, { discountPercent: 0, discountDoctorId: doc }));
  assert.equal(none.discount.doctorId, null);
});

test("রেফারার: মডিউল বন্ধ থাকলে প্রত্যাখ্যান; অন্য ক্লিনিকের রেফারার পাওয়া যায় না", opts, async () => {
  const f = await makeClinic({ referral: false });
  await assert.rejects(S.svc.createInvoice(f.ctx(), input(f, { referrerId: String(oid()) })), (e) => e.code === "referral_disabled");

  const a = await makeClinic({ referral: true });
  const b = await makeClinic({ referral: true });
  const col = mongoose.connection.collection("referrers");
  const ref = await col.insertOne({ clinicId: new mongoose.Types.ObjectId(a.clinicId), name: "করিম", type: "agent", active: true });
  const got = await S.svc.createInvoice(a.ctx(), input(a, { referrerId: String(ref.insertedId) }));
  assert.equal(got.referrer.name, "করিম");
  await assert.rejects(S.svc.createInvoice(b.ctx(), input(b, { referrerId: String(ref.insertedId) })), (e) => e.code === "referrer_not_found");
  const inactive = await col.insertOne({ clinicId: new mongoose.Types.ObjectId(a.clinicId), name: "বন্ধ", active: false });
  await assert.rejects(S.svc.createInvoice(a.ctx(), input(a, { referrerId: String(inactive.insertedId) })), (e) => e.code === "referrer_inactive");
});

// ---- পেমেন্ট ----

test("addPayment: অতিরিক্ত পেমেন্ট প্রত্যাখ্যান; বাকি ঠিকভাবে কমে", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, input(f, { payments: [{ amount: 15000, method: "cash" }] }));
  assert.equal(inv.due, 30000);
  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 30001, method: "cash" }), (e) => e.code === "overpayment" && /[\u0980-\u09FF]/.test(e.message));
  const r = await S.svc.addPayment(c, inv.id, { amount: 30000, method: "bkash", txnRef: "T9" });
  assert.equal(r.invoice.paid, 45000);
  assert.equal(r.invoice.due, 0);
  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 1, method: "cash" }), (e) => e.code === "overpayment");
  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 0, method: "cash" }), (e) => e.code === "invalid_amount");
  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 5, method: "cheque" }), (e) => e.code === "invalid_method");
});

test("addPayment: সমান্তরাল ৮টি ৩০০০ — ১০০০০ এর বিলে ঠিক ৩টি সফল, কোনোভাবেই অতিরিক্ত নয়", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, { ...input(f), items: [{ type: "service", name: "সেবা", unitPrice: 10000 }] });
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => S.svc.addPayment(c, inv.id, { amount: 3000, method: "cash" })));
  const ok = results.filter((r) => r.status === "fulfilled").length;
  assert.equal(ok, 3);
  for (const r of results.filter((x) => x.status === "rejected")) assert.ok(["overpayment", "invoice_busy"].includes(r.reason.code), r.reason.code);
  const after = await S.scoped(S.M.Invoice, f.clinicId).findById(inv.id).lean();
  const rows = await S.scoped(S.M.Payment, f.clinicId).find({ invoiceId: inv.id }).lean();
  const sum = rows.reduce((s, p) => s + p.amount, 0);
  assert.equal(sum, 9000);
  assert.equal(after.paid, sum, "paid = payments এর যোগফল");
  assert.equal(after.due, 1000);
  assert.equal(after.opLockUntil, null, "লক ছাড়া হয়েছে");
});

test("addPayment: idempotencyKey — একই চাবিতে দুবার = একটাই পেমেন্ট; ভিন্ন অঙ্কে দ্বন্দ্ব", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, input(f));
  const key = "pay-key-00001";
  const [a, b] = await Promise.all([S.svc.addPayment(c, inv.id, { amount: 10000, method: "cash", idempotencyKey: key }), S.svc.addPayment(c, inv.id, { amount: 10000, method: "cash", idempotencyKey: key })]);
  assert.equal(a.payment.id, b.payment.id);
  const rows = await S.scoped(S.M.Payment, f.clinicId).find({ invoiceId: inv.id }).lean();
  assert.equal(rows.length, 1);
  assert.equal((await S.scoped(S.M.Invoice, f.clinicId).findById(inv.id).lean()).paid, 10000);
  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 20000, method: "cash", idempotencyKey: key }), (e) => e.code === "idempotency_mismatch");
});

// ---- রিফান্ড ও বাতিল ----

test("refund + cancel: কারণ আবশ্যক; রিফান্ড জমার বেশি নয়; জমা থাকতে বাতিল নয়; বাতিলে বাকি ০", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, input(f, { payments: [{ amount: 45000, method: "cash" }] }));

  await assert.rejects(S.svc.refundPayment(c, inv.id, { amount: 1000, method: "cash", reason: "" }), (e) => e.code === "reason_required");
  await assert.rejects(S.svc.refundPayment(c, inv.id, { amount: 45001, method: "cash", reason: "ভুল" + "বিল" }), (e) => e.code === "refund_exceeds_paid");
  await assert.rejects(S.svc.cancelInvoice(c, inv.id, ""), (e) => e.code === "reason_required");
  await assert.rejects(S.svc.cancelInvoice(c, inv.id, "ভুল বিল"), (e) => e.code === "cancel_has_payments");

  const half = await S.svc.refundPayment(c, inv.id, { amount: 20000, method: "cash", reason: "একটা টেস্ট বাদ" });
  assert.equal(half.invoice.paid, 25000);
  assert.equal(half.invoice.due, 20000);
  assert.equal(half.payment.type, "refund");

  await S.svc.refundPayment(c, inv.id, { amount: 25000, method: "cash", reason: "বিল বাতিল হবে" });
  const cancelled = await S.svc.cancelInvoice(c, inv.id, "রোগী আসেননি");
  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.due, 0);
  assert.equal(cancelled.paid, 0);
  assert.equal(cancelled.cancelReason, "রোগী আসেননি");

  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 100, method: "cash" }), (e) => e.code === "invoice_cancelled");
  await assert.rejects(S.svc.cancelInvoice(c, inv.id, "আবার বাতিল"), (e) => e.code === "already_cancelled");
  await assert.rejects(S.svc.refundPayment(c, inv.id, { amount: 100, method: "cash", reason: "কারণ আছে" }), (e) => e.code === "invoice_cancelled");

  const adj = await S.scoped(S.M.Adjustment, f.clinicId).find({ invoiceId: inv.id }).lean();
  assert.deepEqual(adj.map((a) => a.type).sort(), ["cancel", "refund", "refund"]);
  const audit = await S.scoped((await import("../../src/lib/models/AuditLog.js")).default, f.clinicId).find({}).lean();
  const actions = audit.map((a) => a.action);
  for (const a of ["invoice.create", "payment.refund", "invoice.cancel"]) assert.ok(actions.includes(a), `অডিটে ${a}`);
});

test("আইটেম লকড: পেমেন্ট/রিফান্ড/বাতিলে আইটেম ও মোট অপরিবর্তিত", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, { ...input(f), items: [{ type: "test", refId: String(f.cbc._id) }, { type: "package", refId: String(f.pkg._id) }] });
  // পরে টেস্টের দাম বদলালেও ইনভয়েস বদলায় না
  await S.scoped(S.M.Test, f.clinicId).updateOne({ _id: f.cbc._id }, { $set: { price: 99999 } });
  await S.svc.addPayment(c, inv.id, { amount: 1000, method: "cash" });
  await S.svc.refundPayment(c, inv.id, { amount: 500, method: "cash", reason: "পরীক্ষা" });
  const doc = await S.scoped(S.M.Invoice, f.clinicId).findById(inv.id).lean();
  assert.equal(doc.locked, true);
  assert.equal(doc.items[0].unitPrice, 45000);
  assert.equal(doc.subtotal, inv.subtotal);
  assert.equal(doc.total, inv.total);
  assert.deepEqual(doc.items.map((i) => i.name), inv.items.map((i) => i.name));
  // সার্ভিসের পাবলিক এপিআইতে আইটেম বদলানোর কোনো ফাংশন নেই
  for (const name of Object.keys(S.svc)) assert.ok(!/updateItems|editItems|setItems/i.test(name), name);
});

test("reconcileInvoice: অসংগতি payments থেকে সেরে যায়", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, input(f, { payments: [{ amount: 10000, method: "cash" }] }));
  await S.scoped(S.M.Invoice, f.clinicId).updateOne({ _id: inv.id }, { $set: { paid: 99, due: 1 } }); // ক্র্যাশের অনুকরণ
  const r = await S.svc.reconcileInvoice(c, inv.id);
  assert.equal(r.changed, true);
  assert.equal(r.invoice.paid, 10000);
  assert.equal(r.invoice.due, 35000);
  assert.equal((await S.svc.reconcileInvoice(c, inv.id)).changed, false);
});

// ---- ট্যানান্ট আইসোলেশন ও মডিউল বন্ধ ----

test("tenant isolation: অন্য ক্লিনিকের ইনভয়েসে কোনো কাজ, পড়া বা তৈরি চলে না", opts, async () => {
  const a = await makeClinic();
  const b = await makeClinic();
  const inv = await S.svc.createInvoice(a.ctx(), input(a, { payments: [{ amount: 10000, method: "cash" }] }));
  const bc = b.ctx();

  await assert.rejects(S.svc.addPayment(bc, inv.id, { amount: 100, method: "cash" }), (e) => e.code === "invoice_not_found");
  await assert.rejects(S.svc.refundPayment(bc, inv.id, { amount: 100, method: "cash", reason: "পরীক্ষা" }), (e) => e.code === "invoice_not_found");
  await assert.rejects(S.svc.cancelInvoice(bc, inv.id, "পরীক্ষা"), (e) => e.code === "invoice_not_found");
  await assert.rejects(S.svc.reconcileInvoice(bc, inv.id), (e) => e.code === "invoice_not_found");
  await assert.rejects(S.queries.getInvoiceDetail(b.clinicId, inv.id), (e) => e.code === "invoice_not_found");
  await assert.rejects(S.print.logPrint(bc, inv.id, {}), (e) => e.code === "invoice_not_found");

  assert.equal((await S.queries.listInvoices(b.clinicId, {})).total, 0);
  assert.equal((await S.queries.listInvoices(a.clinicId, {})).total, 1);

  // A এর রোগী/টেস্ট/ডাক্তার দিয়ে B তে বিল হয় না
  await assert.rejects(S.svc.createInvoice(bc, { patientId: String(a.patient._id), items: [{ type: "test", refId: String(b.cbc._id) }] }), (e) => e.code === "patient_not_found");
  await assert.rejects(S.svc.createInvoice(bc, { patientId: String(b.patient._id), items: [{ type: "test", refId: String(a.cbc._id) }] }), (e) => e.code === "test_not_found");
  await assert.rejects(S.svc.createInvoice(bc, { patientId: String(b.patient._id), items: [{ type: "visit", refId: String(a.doctor._id) }] }), (e) => e.code === "doctor_not_found");
  await assert.rejects(S.svc.createInvoice(bc, input(b, { discountPercent: 5, discountDoctorId: String(a.doctor._id) })), (e) => e.code === "discount_doctor_invalid");

  // A অক্ষত
  const doc = await S.scoped(S.M.Invoice, a.clinicId).findById(inv.id).lean();
  assert.equal(doc.paid, 10000);
  assert.equal(doc.status, "active");

  // রিপোর্টও ক্লিনিক-ভিত্তিক
  const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
  const rb = await S.reports.dailyCollectionReport(b.clinicId, today, today);
  assert.equal(rb.totals.net, 0);
  const ra = await S.reports.dailyCollectionReport(a.clinicId, today, today);
  assert.equal(ra.totals.net, 10000);
});

test("মডিউল বন্ধ: billing=false হলে সব সার্ভিস ফাংশন ব্লক", opts, async () => {
  const on = await makeClinic();
  const inv = await S.svc.createInvoice(on.ctx(), input(on));
  const offCtx = on.ctx("clinic_admin", { billing: false });
  const blocked = (e) => e.code === "module_disabled";
  await assert.rejects(S.svc.createInvoice(offCtx, input(on)), blocked);
  await assert.rejects(S.svc.addPayment(offCtx, inv.id, { amount: 100, method: "cash" }), blocked);
  await assert.rejects(S.svc.refundPayment(offCtx, inv.id, { amount: 100, method: "cash", reason: "পরীক্ষা" }), blocked);
  await assert.rejects(S.svc.cancelInvoice(offCtx, inv.id, "পরীক্ষা"), blocked);
  await assert.rejects(S.print.logPrint(offCtx, inv.id, {}), blocked);
  const none = on.ctx("clinic_admin", {});
  await assert.rejects(S.svc.createInvoice(none, input(on)), blocked);
});

// ---- ইভেন্ট ----

test("ইভেন্ট: DB লেখার পরে, চুক্তির পেলোডে; ব্যর্থ কাজে নয়", opts, async () => {
  S.events.__resetEvents();
  const f = await makeClinic();
  const c = f.ctx();
  const seen = [];
  for (const name of ["invoice.created", "payment.received", "invoice.cancelled", "payment.refunded"]) {
    S.events.on(name, async (p) => {
      // হ্যান্ডলার চলার সময় ডাটাবেসে ডেটা আগে থেকেই আছে
      const row = await S.scoped(S.M.Invoice, f.clinicId).findById(p.invoice.id).lean();
      seen.push({ name, p, dbPaid: row?.paid, dbStatus: row?.status });
    });
  }
  const inv = await S.svc.createInvoice(c, input(f, { payments: [{ amount: 10000, method: "cash" }] }));
  assert.deepEqual(seen.map((s) => s.name), ["invoice.created", "payment.received"]);
  assert.equal(seen[0].p.invoice.invoiceNo, inv.invoiceNo);
  assert.equal(seen[0].dbPaid, 10000, "invoice.created এর সময়ই চূড়ান্ত paid লেখা");
  assert.equal(seen[1].p.payment.amount, 10000);
  assert.equal(seen[1].p.ctx.clinicId, f.clinicId);

  await S.svc.addPayment(c, inv.id, { amount: 5000, method: "nagad" });
  await S.svc.refundPayment(c, inv.id, { amount: 15000, method: "cash", reason: "পরীক্ষা" });
  await S.svc.cancelInvoice(c, inv.id, "পরীক্ষা শেষ");
  assert.deepEqual(seen.map((s) => s.name), ["invoice.created", "payment.received", "payment.received", "payment.refunded", "invoice.cancelled"]);
  const cancelled = seen.at(-1);
  assert.equal(cancelled.p.reason, "পরীক্ষা শেষ");
  assert.equal(cancelled.dbStatus, "cancelled");

  const before = seen.length;
  await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 1, method: "cash" })); // বাতিল ইনভয়েস
  await assert.rejects(S.svc.createInvoice(c, { ...input(f), items: [] }));
  assert.equal(seen.length, before, "ব্যর্থ কাজে ইভেন্ট নেই");
  S.events.__resetEvents();
});

// ---- প্রিন্ট লগ ----

test("print-log: প্রথম প্রিন্টে billing.print, রিপ্রিন্টে billing.reprint; printCount ও PrintLog", opts, async () => {
  const f = await makeClinic();
  const inv = await S.svc.createInvoice(f.ctx(), input(f));
  const rec = f.ctx("receptionist");
  const first = await S.print.logPrint(rec, inv.id, { copies: ["customer", "office"], paper: "A4" });
  assert.deepEqual(first, { printCount: 1, isReprint: false });
  await assert.rejects(S.print.logPrint(rec, inv.id, {}), (e) => e.code === "reprint_not_allowed"); // রিসেপশনিস্টের reprint নেই
  const again = await S.print.logPrint(f.ctx("cashier"), inv.id, { copies: ["office"] });
  assert.deepEqual(again, { printCount: 2, isReprint: true });
  const third = await S.print.logPrint(f.ctx("clinic_admin"), inv.id, {});
  assert.equal(third.printCount, 3);

  const doc = await S.scoped(S.M.Invoice, f.clinicId).findById(inv.id).lean();
  assert.equal(doc.printCount, 3);
  const logs = await S.scoped(S.M.PrintLog, f.clinicId).find({ invoiceId: inv.id }).sort({ printNo: 1 }).lean();
  assert.deepEqual(logs.map((l) => [l.printNo, l.isReprint]), [[1, false], [2, true], [3, true]]);
  assert.deepEqual(logs[0].copies, ["customer", "office"]);
  assert.equal(logs[0].paper, "A4");
});

test("print-log: সমান্তরাল প্রথম-প্রিন্টে (reprint অনুমতি ছাড়া) ঠিক একটি সফল", opts, async () => {
  const f = await makeClinic();
  const inv = await S.svc.createInvoice(f.ctx(), input(f));
  const rec = f.ctx("receptionist");
  const rs = await Promise.allSettled(Array.from({ length: 6 }, () => S.print.logPrint(rec, inv.id, {})));
  assert.equal(rs.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await S.scoped(S.M.Invoice, f.clinicId).findById(inv.id).lean()).printCount, 1);
});

// ---- রিপোর্ট ও তালিকা ----

test("রিপোর্ট: ডাক্তার-ভিত্তিক ডিসকাউন্ট ও দৈনিক কালেকশন (বাতিল বাদ / রিফান্ড নিট)", opts, async () => {
  const f = await makeClinic();
  const d2 = await f.scoped(S.M.Doctor).create({ name: "ডাঃ করিম", visitFee: 60000, active: true });
  const admin = f.ctx("clinic_admin");
  const svc = { type: "service", name: "সেবা", unitPrice: 100000 };
  const mk = (docId, pct, payments) => S.svc.createInvoice(admin, { patientId: String(f.patient._id), items: [svc], discountPercent: pct, discountDoctorId: String(docId), payments });

  await mk(f.doctor._id, 10, [{ amount: 90000, method: "cash" }]); // ডিসকাউন্ট ১০০০০
  await mk(f.doctor._id, 20, [{ amount: 50000, method: "bkash" }]); // ডিসকাউন্ট ২০০০০
  const third = await mk(d2._id, 5, [{ amount: 95000, method: "cash" }]); // ডিসকাউন্ট ৫০০০
  const cancelMe = await mk(d2._id, 50, []); // বাতিল হবে (জমা নেই)
  await S.svc.cancelInvoice(admin, cancelMe.id, "ভুল বিল");
  await S.svc.refundPayment(admin, third.id, { amount: 5000, method: "cash", reason: "আংশিক ফেরত" });

  const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
  const dr = await S.reports.doctorDiscountReport(f.clinicId, today, today);
  const byName = Object.fromEntries(dr.rows.map((r) => [r.doctorName, r]));
  assert.equal(byName["ডাঃ সালমা"].invoices, 2);
  assert.equal(byName["ডাঃ সালমা"].totalDiscount, 30000);
  assert.equal(byName["ডাঃ সালমা"].avgPercent, 15);
  assert.equal(byName["ডাঃ করিম"].invoices, 1, "বাতিল ইনভয়েস গোনা হয়নি");
  assert.equal(byName["ডাঃ করিম"].totalDiscount, 5000);
  assert.equal(dr.totals.totalDiscount, 35000);
  assert.equal(dr.rows[0].doctorName, "ডাঃ সালমা"); // বেশি ডিসকাউন্ট আগে

  const dc = await S.reports.dailyCollectionReport(f.clinicId, today, today);
  assert.equal(dc.days.length, 1);
  assert.equal(dc.days[0].byMethod.cash.received, 185000);
  assert.equal(dc.days[0].byMethod.cash.refunded, 5000);
  assert.equal(dc.days[0].byMethod.cash.net, 180000);
  assert.equal(dc.days[0].byMethod.bkash.net, 50000);
  assert.equal(dc.totals.net, 230000);

  await assert.rejects(S.reports.doctorDiscountReport(f.clinicId, "2026-12-06", "2026-12-01"), (e) => e.code === "invalid_range");
});

test("তালিকা: ফিল্টার (বাকি, অবস্থা, রোগী/ফোন/নম্বর) ও পাতা", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const a = await S.svc.createInvoice(c, input(f, { payments: [{ amount: 45000, method: "cash" }] }));
  const b = await S.svc.createInvoice(c, input(f));
  const x = await S.svc.createInvoice(c, input(f));
  await S.svc.cancelInvoice(c, x.id, "ভুল বিল");

  const all = await S.queries.listInvoices(f.clinicId, {});
  assert.equal(all.total, 3);
  assert.equal(all.invoices[0].invoiceNo, x.invoiceNo, "নতুন আগে");
  const dueOnly = await S.queries.listInvoices(f.clinicId, { dueOnly: "1" });
  assert.deepEqual(dueOnly.invoices.map((i) => i.id), [b.id]);
  const cancelled = await S.queries.listInvoices(f.clinicId, { status: "cancelled" });
  assert.deepEqual(cancelled.invoices.map((i) => i.id), [x.id]);
  assert.equal((await S.queries.listInvoices(f.clinicId, { q: "01712" })).total, 3);
  assert.equal((await S.queries.listInvoices(f.clinicId, { q: "রহিম" })).total, 3);
  assert.equal((await S.queries.listInvoices(f.clinicId, { q: "P-000001" })).total, 3);
  assert.equal((await S.queries.listInvoices(f.clinicId, { q: "অন্য" })).total, 0);
  assert.equal((await S.queries.listInvoices(f.clinicId, { invoiceNo: a.invoiceNo.slice(-6) })).total, 1);
  await assert.rejects(S.queries.listInvoices(f.clinicId, { from: "bad" }), (e) => e.code === "invalid_filter");
  const detail = await S.queries.getInvoiceDetail(f.clinicId, a.id);
  assert.equal(detail.payments.length, 1);
  assert.equal(detail.invoice.items.length, 1);
});

// ---- ব্যর্থতা ও ক্ষতিপূরণ ----

test("তৈরির মাঝপথে পেমেন্ট লিখতে ব্যর্থ হলে: পেমেন্ট মুছে ইনভয়েস সিস্টেম-বাতিল, লক ছাড়া, ইভেন্ট নেই", opts, async () => {
  S.events.__resetEvents();
  const f = await makeClinic();
  const c = f.ctx();
  const seen = [];
  S.events.on("invoice.created", async () => seen.push("created"));
  S.events.on("payment.received", async () => seen.push("received"));

  const original = S.M.Payment.create;
  let calls = 0;
  S.M.Payment.create = function (...args) {
    calls += 1;
    if (calls === 2) return Promise.reject(new Error("ডাটাবেস ত্রুটির অনুকরণ"));
    return original.apply(this, args);
  };
  try {
    await assert.rejects(
      S.svc.createInvoice(c, input(f, { payments: [{ amount: 10000, method: "cash" }, { amount: 5000, method: "bkash" }] })),
      /অনুকরণ/
    );
  } finally {
    S.M.Payment.create = original;
  }

  const invoices = await S.scoped(S.M.Invoice, f.clinicId).find({}).lean();
  assert.equal(invoices.length, 1, "নম্বর খরচ হয়েছে, কিন্তু ইনভয়েস ঝুলে নেই — বাতিল অবস্থায় রেকর্ড আছে");
  const inv = invoices[0];
  assert.equal(inv.status, "cancelled");
  assert.equal(inv.paid, 0);
  assert.equal(inv.due, 0);
  assert.equal(inv.cancelledBy, "system");
  assert.match(inv.cancelReason, /সিস্টেম ত্রুটি/);
  assert.equal(inv.opLockUntil, null, "লক ছাড়া");
  assert.equal(inv.opLockToken, undefined);
  assert.equal(await S.scoped(S.M.Payment, f.clinicId).countDocuments({}), 0, "আংশিক পেমেন্ট মুছে গেছে");
  const adj = await S.scoped(S.M.Adjustment, f.clinicId).find({ invoiceId: inv._id }).lean();
  assert.deepEqual(adj.map((a) => a.type), ["cancel"]);
  assert.deepEqual(seen, [], "ব্যর্থ তৈরিতে ইভেন্ট নেই");

  // পরের ইনভয়েস স্বাভাবিক, নম্বর ক্রমিক (ফাঁক নেই: ব্যর্থটাও নম্বর ধরে রেখেছে)
  const next = await S.svc.createInvoice(c, input(f));
  assert.equal(next.invoiceSeq, inv.invoiceSeq + 1);
  S.events.__resetEvents();
});

test("পেমেন্টের পরে paid/due আপডেট ব্যর্থ হলে: পেমেন্ট ফেরত নেওয়া হয় (ক্ষতিপূরণ)", opts, async () => {
  const f = await makeClinic();
  const c = f.ctx();
  const inv = await S.svc.createInvoice(c, input(f));
  const I = S.M.Invoice;
  const original = I.findOneAndUpdate;
  let armed = false;
  I.findOneAndUpdate = function (filter, update, ...rest) {
    // addPayment এর setTotals কলটি (paid সেট করে) ব্যর্থ করা
    if (armed && update?.$set && "paid" in update.$set) return { lean: () => Promise.reject(new Error("আপডেট ব্যর্থ")) }; // Query এর মতো chainable
    return original.call(this, filter, update, ...rest);
  };
  armed = true;
  try {
    await assert.rejects(S.svc.addPayment(c, inv.id, { amount: 10000, method: "cash" }), /আপডেট ব্যর্থ/);
  } finally {
    armed = false;
    I.findOneAndUpdate = original;
  }
  assert.equal(await S.scoped(S.M.Payment, f.clinicId).countDocuments({ invoiceId: inv.id }), 0, "পেমেন্ট ঝুলে নেই");
  const doc = await S.scoped(S.M.Invoice, f.clinicId).findById(inv.id).lean();
  assert.equal(doc.paid, 0);
  assert.equal(doc.opLockUntil, null, "লক ছাড়া");
  // এরপর স্বাভাবিক পেমেন্ট চলে
  const ok = await S.svc.addPayment(c, inv.id, { amount: 10000, method: "cash" });
  assert.equal(ok.invoice.paid, 10000);
});
