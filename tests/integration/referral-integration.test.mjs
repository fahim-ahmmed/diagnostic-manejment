// ফেজ ৫ ইন্টিগ্রেশন (আসল MongoDB): হ্যান্ডলার idempotency, মডিউল বন্ধ, টেন্যান্ট আইসোলেশন, পেআউট ঠিক একবার।
// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration`
import test from "node:test";
import assert from "node:assert/strict";
import { makeInvoice, makePayment, item } from "../fixtures/referral-billing-fixtures.mjs";

const uri = process.env.MONGODB_URI_TEST;
const skip = !uri && "MONGODB_URI_TEST সেট করা নেই";

async function boot() {
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = `ref_test_${Date.now()}`;
  const mongoose = (await import("mongoose")).default;
  const { connectDB } = await import("../../src/lib/db/connect.js");
  await connectDB();
  const m = {
    mongoose,
    Clinic: (await import("../../src/lib/models/Clinic.js")).default,
    Doctor: (await import("../../src/lib/models/Doctor.js")).default,
    Commission: (await import("../../src/lib/models/Commission.js")).default,
    CommissionPayout: (await import("../../src/lib/models/CommissionPayout.js")).default,
    scoped: (await import("../../src/lib/db/scoped.js")).scoped,
    svc: await import("../../src/lib/referral/service.js"),
    emit: (await import("../../src/lib/events/index.js")).emit,
  };
  await Promise.all([m.Commission.init(), m.CommissionPayout.init(), (await import("../../src/lib/models/Referrer.js")).default.init()]);
  return m;
}

async function mkClinic(m, slug, modules) {
  const c = await m.Clinic.create({ name: slug, slug, modules });
  const clinicId = String(c._id);
  return { clinicId, clinic: { id: clinicId, modules }, user: { id: "u-admin", name: "অ্যাডমিন" }, role: "clinic_admin" };
}

/** ইনভয়েসকে "invoices" কালেকশনে সরাসরি বসায় (ফেজ ৪ এর মডেল নেই) এবং ইভেন্টের payload এর আকারে ফেরত দেয় */
async function putInvoice(m, ctx, opts) {
  const inv = makeInvoice(opts);
  const doc = { ...inv, _id: new m.mongoose.Types.ObjectId(inv._id), clinicId: new m.mongoose.Types.ObjectId(ctx.clinicId), patientId: new m.mongoose.Types.ObjectId(inv.patientId) };
  await m.mongoose.connection.collection("invoices").insertOne(doc);
  return inv;
}

const rule10 = { defaultPercent: 10, byCategory: [], byTest: [], flat: [] };

test("কমিশন হ্যান্ডলার ও পেআউট (real MongoDB)", { skip }, async (t) => {
  const m = await boot();
  const A = await mkClinic(m, `a-${Date.now()}`, { referral: true, accounts: true, billing: true });
  const B = await mkClinic(m, `b-${Date.now()}`, { referral: true });
  const OFF = await mkClinic(m, `off-${Date.now()}`, { referral: false });

  try {
    const agentA = await m.svc.createReferrer(A, { name: "এজেন্ট", phone: "", type: "agent", active: true, note: "", commissionRule: rule10 });
    const agentB = await m.svc.createReferrer(B, { name: "এজেন্ট বি", phone: "", type: "agent", active: true, note: "", commissionRule: rule10 });
    const agentOff = await m.svc.createReferrer(OFF, { name: "অফ", phone: "", type: "agent", active: true, note: "", commissionRule: rule10 });
    const ref = (r) => ({ referrerId: r._id, name: r.name, type: r.type });
    const commissionsOf = (ctx, q = {}) => m.scoped(m.Commission, ctx.clinicId).find(q).lean();

    await t.test("pickList আকার (চুক্তি 5.3) ও টেন্যান্ট আলাদা", async () => {
      const list = await m.svc.referrerPickList(A.clinicId);
      assert.deepEqual(list, [{ id: String(agentA._id), name: "এজেন্ট", type: "agent" }]);
      assert.deepEqual((await m.svc.referrerPickList(B.clinicId)).map((x) => x.name), ["এজেন্ট বি"]);
    });

    await t.test("invoice.created: বারবার/একযোগী ইভেন্টেও একটাই কমিশন (idempotent)", async () => {
      const inv = await putInvoice(m, A, { items: [item({ unitPrice: 50000 }), item({ unitPrice: 30000 })], discountPercent: 10, discountDoctorId: "d1", referrer: ref(agentA) });
      await Promise.all([m.emit("invoice.created", { ctx: A, invoice: inv }), m.emit("invoice.created", { ctx: A, invoice: inv }), m.emit("invoice.created", { ctx: A, invoice: inv })]);
      await m.emit("invoice.created", { ctx: A, invoice: inv });
      const list = await commissionsOf(A);
      assert.equal(list.length, 1);
      assert.equal(list[0].amount, 7200); // 72000 × 10%
      assert.equal(list[0].status, "due");
      assert.equal(String(list[0].invoiceId), inv._id);
    });

    await t.test("মডিউল বন্ধ (referral=false): কমিশন তৈরি হয় না", async () => {
      const inv = await putInvoice(m, OFF, { items: [item({ unitPrice: 10000 })], referrer: ref(agentOff) });
      await m.emit("invoice.created", { ctx: OFF, invoice: inv });
      assert.equal((await commissionsOf(OFF)).length, 0);
    });

    await t.test("টেন্যান্ট আইসোলেশন: অন্য ক্লিনিকের রেফারার দিয়ে কমিশন হয় না; তালিকা/রেফারার/পেআউট আলাদা", async () => {
      const inv = await putInvoice(m, B, { items: [item({ unitPrice: 10000 })], referrer: ref(agentA) }); // B এর ইনভয়েসে A এর রেফারার
      await m.emit("invoice.created", { ctx: B, invoice: inv });
      assert.equal((await commissionsOf(B)).length, 0);

      assert.equal((await m.svc.listCommissions(B.clinicId)).total, 0);
      await assert.rejects(() => m.svc.getReferrer(B.clinicId, String(agentA._id)), (e) => e.status === 404);
      const aCommission = (await commissionsOf(A))[0];
      await assert.rejects(
        () => m.svc.createPayout(B, { referrerId: String(agentB._id), commissionIds: [String(aCommission._id)], recoveries: [], amount: aCommission.amount, method: "cash", note: "" }),
        (e) => e.status === 409 && e.code === "commission_not_found"
      );
      assert.equal((await m.scoped(m.Commission, A.clinicId).findById(aCommission._id).lean()).status, "due");
    });

    await t.test("invoice.cancelled: due → void; আবার পাঠালে কিছুই বদলায় না", async () => {
      const inv = await putInvoice(m, A, { items: [item({ unitPrice: 20000 })], referrer: ref(agentA) });
      await m.emit("invoice.created", { ctx: A, invoice: inv });
      const cancelled = { ...inv, status: "cancelled" };
      await m.emit("invoice.cancelled", { ctx: A, invoice: cancelled });
      const c1 = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      assert.equal(c1.status, "void");
      await m.emit("invoice.cancelled", { ctx: A, invoice: cancelled });
      const c2 = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      assert.equal(c2.status, "void");
      assert.deepEqual(c2.recoveries, []);
      // বাতিল হওয়ার পরে created আবার এলে নতুন কমিশন হয় না
      await m.emit("invoice.created", { ctx: A, invoice: cancelled });
      assert.equal((await commissionsOf(A, { invoiceId: inv._id })).length, 1);
    });

    await t.test("payment.refunded: আংশিক রিফান্ডে আনুপাতিক সমন্বয়, একই পেমেন্ট দুবার গোনা হয় না", async () => {
      const inv = await putInvoice(m, A, { items: [item({ unitPrice: 100000 })], referrer: ref(agentA) }); // কমিশন 10000
      await m.emit("invoice.created", { ctx: A, invoice: inv });
      const refund = makePayment({ invoiceId: inv._id, type: "refund", amount: 25000 });
      await m.emit("payment.refunded", { ctx: A, invoice: inv, payment: refund });
      await m.emit("payment.refunded", { ctx: A, invoice: inv, payment: refund });
      const c = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      assert.equal(c.adjustment, -2500);
      assert.equal(c.refunds.length, 1);
      assert.equal(c.status, "due");
    });

    // ---- পেআউট ----
    const due = async () => (await commissionsOf(A, { status: "due", referrerId: agentA._id })).filter((c) => c.amount > 0);

    await t.test("পেআউট: একযোগী দুটো অনুরোধে প্রতিটা কমিশন ঠিক একবারই paid", async () => {
      const list = await due();
      assert.ok(list.length >= 2);
      const ids = list.map((c) => String(c._id));
      const amount = list.reduce((a, c) => a + c.amount + c.adjustment, 0);
      const body = { referrerId: String(agentA._id), commissionIds: ids, recoveries: [], amount, method: "cash", note: "" };
      const results = await Promise.allSettled([m.svc.createPayout(A, body), m.svc.createPayout(A, body)]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1, "ঠিক একটা সফল");
      const rejected = results.find((r) => r.status === "rejected");
      assert.equal(rejected.reason.status, 409);

      const payouts = await m.scoped(m.CommissionPayout, A.clinicId).find({}).lean();
      assert.equal(payouts.length, 1);
      assert.equal(payouts[0].amount, amount);
      const paid = await commissionsOf(A, { _id: { $in: ids } });
      assert.ok(paid.every((c) => c.status === "paid" && String(c.payoutId) === String(payouts[0]._id) && typeof c.paidAmount === "number"));
    });

    await t.test("পেআউট: আগেই paid কমিশন বাছলে প্রত্যাখ্যান, কিছুই বদলায় না (রোলব্যাক)", async () => {
      const fresh = await putInvoice(m, A, { items: [item({ unitPrice: 40000 })], referrer: ref(agentA) });
      await m.emit("invoice.created", { ctx: A, invoice: fresh });
      const freshC = (await commissionsOf(A, { invoiceId: fresh._id }))[0];
      const alreadyPaid = (await commissionsOf(A, { status: "paid" }))[0];
      const before = await m.scoped(m.CommissionPayout, A.clinicId).countDocuments({});
      await assert.rejects(
        () => m.svc.createPayout(A, { referrerId: String(agentA._id), commissionIds: [String(freshC._id), String(alreadyPaid._id)], recoveries: [], amount: 1, method: "cash", note: "" }),
        (e) => e.status === 409
      );
      assert.equal((await m.scoped(m.Commission, A.clinicId).findById(freshC._id).lean()).status, "due");
      assert.equal(await m.scoped(m.CommissionPayout, A.clinicId).countDocuments({}), before);
    });

    await t.test("পেআউট: ভুল অঙ্ক (পুরনো স্ক্রিন) প্রত্যাখ্যান", async () => {
      const [c] = await due();
      await assert.rejects(
        () => m.svc.createPayout(A, { referrerId: String(agentA._id), commissionIds: [String(c._id)], recoveries: [], amount: c.amount + 1, method: "cash", note: "" }),
        (e) => e.code === "amount_mismatch"
      );
      assert.equal((await m.scoped(m.Commission, A.clinicId).findById(c._id).lean()).status, "due");
    });

    await t.test("paid কমিশনের ইনভয়েস বাতিল → clawback (একবারই); পরের পেআউটে কাটা যায়, দুবার নয়", async () => {
      const inv = await putInvoice(m, A, { items: [item({ unitPrice: 100000 })], referrer: ref(agentA) });
      await m.emit("invoice.created", { ctx: A, invoice: inv });
      const c = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      await m.svc.createPayout(A, { referrerId: String(agentA._id), commissionIds: [String(c._id)], recoveries: [], amount: 10000, method: "cash", note: "" });

      const cancelled = { ...inv, status: "cancelled" };
      await m.emit("invoice.cancelled", { ctx: A, invoice: cancelled });
      await m.emit("invoice.cancelled", { ctx: A, invoice: cancelled });
      const after = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      assert.equal(after.status, "paid");
      assert.equal(after.recoveries.filter((r) => r.kind === "clawback").length, 1);
      assert.equal(after.recoveries[0].amount, 10000);

      // নতুন কমিশন 30000, তার থেকে 10000 ফেরতযোগ্য কাটা → নেট 20000
      const inv2 = await putInvoice(m, A, { items: [item({ unitPrice: 300000 })], referrer: ref(agentA) });
      await m.emit("invoice.created", { ctx: A, invoice: inv2 });
      const c2 = (await commissionsOf(A, { invoiceId: inv2._id }))[0];
      const payable = await m.svc.getPayable(A.clinicId, String(agentA._id));
      assert.equal(payable.recoveries.length, 1);
      const rec = payable.recoveries[0];
      const body = { referrerId: String(agentA._id), commissionIds: [String(c2._id)], recoveries: [{ commissionId: rec.commissionId, recoveryId: rec.recoveryId }], amount: 20000, method: "cash", note: "" };
      const p = await m.svc.createPayout(A, body);
      assert.equal(p.amount, 20000);
      assert.equal(p.deductions, 10000);
      // একই recovery আবার কাটতে গেলে প্রত্যাখ্যান
      const inv3 = await putInvoice(m, A, { items: [item({ unitPrice: 300000 })], referrer: ref(agentA) });
      await m.emit("invoice.created", { ctx: A, invoice: inv3 });
      const c3 = (await commissionsOf(A, { invoiceId: inv3._id }))[0];
      await assert.rejects(
        () => m.svc.createPayout(A, { ...body, commissionIds: [String(c3._id)] }),
        (e) => e.code === "recovery_not_available"
      );
    });

    await t.test("ডিসকাউন্ট-ডাক্তার ≠ রেফারার: ডাক্তারের অংশ আলাদা recovery, ডাক্তারের নিজের পেআউটে কাটা যায়", async () => {
      const { saveCommissionSettings } = m.svc;
      await saveCommissionSettings(A, { commissionOn: "gross", discountBorneBy: "doctor" });
      const doc = await m.scoped(m.Doctor, A.clinicId).create({ name: "ডা. এক" });
      const docRef = await m.svc.createReferrer(A, { name: "ডা. এক", phone: "", type: "doctor", doctorId: String(doc._id), active: true, note: "", commissionRule: rule10 });

      // এজেন্টের ইনভয়েস, ডিসকাউন্ট ডা. এক এর নামে (10% of 100000 = 10000)
      const inv = await putInvoice(m, A, { items: [item({ unitPrice: 100000 })], discountPercent: 10, discountDoctorId: String(doc._id), discountDoctorName: "ডা. এক", referrer: ref(agentA) });
      await m.emit("invoice.created", { ctx: A, invoice: inv });
      const c = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      assert.equal(c.amount, 10000, "এজেন্টের কমিশন অক্ষত (gross 10% × 100000)");
      assert.equal(c.discountShare, 10000);
      assert.equal(c.recoveries.length, 1);
      assert.equal(c.recoveries[0].kind, "discount_doctor");

      // ডা. এক এর নিজের কমিশন 25000; কর্তন 10000 → নেট 15000
      const own = await putInvoice(m, A, { items: [item({ unitPrice: 250000 })], referrer: ref(docRef) });
      await m.emit("invoice.created", { ctx: A, invoice: own });
      const ownC = (await commissionsOf(A, { invoiceId: own._id }))[0];
      const payable = await m.svc.getPayable(A.clinicId, String(docRef._id));
      assert.deepEqual(payable.recoveries.map((r) => r.amount), [10000]);
      const rec = payable.recoveries[0];
      const p = await m.svc.createPayout(A, {
        referrerId: String(docRef._id), commissionIds: [String(ownC._id)], recoveries: [{ commissionId: rec.commissionId, recoveryId: rec.recoveryId }],
        amount: 15000, method: "cash", note: "",
      });
      assert.equal(p.amount, 15000);
      const settled = (await commissionsOf(A, { invoiceId: inv._id }))[0];
      assert.equal(settled.recoveries[0].status, "settled");
      assert.equal(String(settled.recoveries[0].payoutId), String(p._id));
      assert.equal(settled.status, "due", "এজেন্টের কমিশন নিজের জায়গায় বকেয়াই");
    });

    await t.test("রেফারার মোছা: ইতিহাস থাকলে 409; ইতিহাস না থাকলে মোছা যায়", async () => {
      await assert.rejects(() => m.svc.deleteReferrer(A, String(agentA._id)), (e) => e.status === 409);
      const spare = await m.svc.createReferrer(A, { name: "স্পেয়ার", phone: "", type: "pro", active: true, note: "", commissionRule: rule10 });
      assert.deepEqual(await m.svc.deleteReferrer(A, String(spare._id)), { ok: true });
    });

    await t.test("একই ডাক্তারের জন্য দ্বিতীয় রেফারার → 409", async () => {
      const doc = await m.scoped(m.Doctor, A.clinicId).create({ name: "ডা. দুই" });
      const body = { name: "ডা. দুই", phone: "", type: "doctor", doctorId: String(doc._id), active: true, note: "", commissionRule: rule10 };
      await m.svc.createReferrer(A, body);
      await assert.rejects(() => m.svc.createReferrer(A, body), (e) => e.status === 409 && e.code === "doctor_already_linked");
    });
  } finally {
    await m.mongoose.connection.dropDatabase();
    await m.mongoose.disconnect();
  }
});
