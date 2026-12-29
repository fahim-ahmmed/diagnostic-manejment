// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration`
import test from "node:test";
import assert from "node:assert/strict";

const uri = process.env.MONGODB_URI_TEST;
const opts = { skip: !uri && "MONGODB_URI_TEST সেট করা নেই" };

if (uri) {
  // অ্যাপের connectDB() টেস্ট ডাটাবেসে যাবে
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = `lab_it_${Date.now()}`;
}

async function setup() {
  const mongoose = (await import("mongoose")).default;
  const { connectDB } = await import("../../src/lib/db/connect.js");
  await connectDB();
  const models = {
    Patient: (await import("../../src/lib/models/Patient.js")).default,
    Test: (await import("../../src/lib/models/Test.js")).default,
    LabOrder: (await import("../../src/lib/models/LabOrder.js")).default,
    LabReportVersion: (await import("../../src/lib/models/LabReportVersion.js")).default,
    TestTemplate: (await import("../../src/lib/models/TestTemplate.js")).default,
    Counter: (await import("../../src/lib/models/Counter.js")).default,
  };
  await Promise.all(Object.values(models).map((m) => m.init()));
  const svc = await import("../../src/lib/lab/service.js");
  const events = await import("../../src/lib/events/index.js");
  return { mongoose, models, svc, events };
}

async function seedClinic(models, mongoose) {
  const clinicId = String(new mongoose.Types.ObjectId());
  const patient = await models.Patient.create({
    clinicId, patientNo: "P-000001", patientSeq: 1, name: "রহিম", age: 35, ageUnit: "year", gender: "male",
  });
  const mk = (code, name) => models.Test.create({ clinicId, code, name, category: "Pathology", price: 10000 });
  const cbc = await mk("CBC", "Complete Blood Count");
  const esr = await mk("ESR", "ESR");
  await models.TestTemplate.create({
    clinicId, testId: cbc._id,
    parameters: [{ key: "hb", name: "Hemoglobin", unit: "g/dL", type: "number", refRanges: [{ gender: "male", low: 13, high: 17 }], criticalLow: 7 }],
  });
  const ctx = (id, name) => ({ clinicId, clinic: { modules: { lab: true } }, user: { id, name }, role: "clinic_admin" });
  return { clinicId, patient, cbc, esr, ctx };
}

async function cleanup(mongoose) {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

test("ল্যাব: ইনভয়েস থেকে অর্ডার ইডেমপোটেন্ট, প্যাকেজের ডুপ্লিকেট টেস্ট এক অর্ডার", opts, async () => {
  const { mongoose, models, svc } = await setup();
  try {
    const A = await seedClinic(models, mongoose);
    const invoice = {
      id: String(new mongoose.Types.ObjectId()), invoiceNo: "INV-2026-000001", patientId: String(A.patient._id),
      patient: { patientNo: "P-000001", name: "রহিম", age: 35, ageUnit: "year", gender: "male" },
      items: [
        { type: "test", tests: [{ testId: String(A.cbc._id), code: "CBC", name: "CBC" }] },
        { type: "package", tests: [{ testId: String(A.cbc._id), code: "CBC", name: "CBC" }, { testId: String(A.esr._id), code: "ESR", name: "ESR" }] },
      ],
    };
    const first = await svc.createOrdersFromInvoice(A.clinicId, invoice);
    assert.equal(first.created, 2);
    const second = await svc.createOrdersFromInvoice(A.clinicId, invoice);
    assert.equal(second.created, 0);
    assert.equal(second.skipped, 2);
    assert.equal(await models.LabOrder.countDocuments({ clinicId: A.clinicId }), 2);
    const codes = (await models.LabOrder.find({ clinicId: A.clinicId })).map((o) => o.sampleBarcode);
    assert.equal(new Set(codes).size, 2);
  } finally {
    await cleanup(mongoose);
  }
});

test("ল্যাব: ইভেন্ট হ্যান্ডলার শুধু lab মডিউল চালু থাকলে অর্ডার বানায়", opts, async () => {
  const { mongoose, models, events } = await setup();
  try {
    const A = await seedClinic(models, mongoose);
    const invoice = {
      id: String(new mongoose.Types.ObjectId()), patientId: String(A.patient._id),
      patient: { name: "রহিম", age: 35, ageUnit: "year", gender: "male" },
      items: [{ type: "test", tests: [{ testId: String(A.cbc._id), code: "CBC", name: "CBC" }] }],
    };
    await events.emit("invoice.created", { ctx: { ...A.ctx("u1", "U"), clinic: { modules: { lab: false } } }, invoice });
    assert.equal(await models.LabOrder.countDocuments({ clinicId: A.clinicId }), 0);
    await events.emit("invoice.created", { ctx: A.ctx("u1", "U"), invoice });
    assert.equal(await models.LabOrder.countDocuments({ clinicId: A.clinicId }), 1);
  } finally {
    await cleanup(mongoose);
  }
});

test("ল্যাব: পুরো ফ্লো, আলাদা অনুমোদনকারী, অপরিবর্তনীয় সংস্করণ, সংশোধন", opts, async () => {
  const { mongoose, models, svc } = await setup();
  try {
    const A = await seedClinic(models, mongoose);
    const [order] = await svc.createManualOrders(A.ctx("tech", "Tech"), { patientId: String(A.patient._id), testIds: [String(A.cbc._id)] });
    const tech = A.ctx("tech", "Tech");
    const doc1 = A.ctx("doc1", "Doc 1");
    const doc2 = A.ctx("doc2", "Doc 2");

    // অবস্থার ধাপ লাফানো যায় না
    await assert.rejects(() => svc.saveResults(tech, order.id, { values: { hb: "14" }, submit: true }), /bad_status|ফলাফল লেখা যায় না|CONFLICT|conflict/i);
    await svc.collectSample(tech, order.id);
    await assert.rejects(() => svc.collectSample(tech, order.id)); // দ্বিতীয়বার নয়

    // অবৈধ মান
    await assert.rejects(() => svc.saveResults(tech, order.id, { values: { hb: "abc" } }), /সংখ্যা/);

    const saved = await svc.saveResults(tech, order.id, { values: { hb: "6.5" }, submit: true });
    assert.equal(saved.order.status, "result_entered");
    assert.equal(saved.order.results[0].flag, "C"); // ক্রিটিক্যাল

    // যিনি লিখেছেন তিনি অনুমোদন করতে পারবেন না
    await assert.rejects(() => svc.approveOrder(tech, order.id), /আলাদা|নিজে অনুমোদন/);

    const approved = await svc.approveOrder(doc1, order.id);
    assert.equal(approved.status, "approved");
    assert.equal(approved.currentVersion, 1);
    await assert.rejects(() => svc.approveOrder(doc2, order.id)); // আর result_entered নয়

    const v1 = await models.LabReportVersion.findOne({ clinicId: A.clinicId, version: 1 }).lean();
    assert.equal(v1.results[0].value, "6.5");
    assert.match(v1.verifyCode, /^[A-Z2-9]{8}$/);

    // হস্তান্তর
    const delivered = await svc.deliverOrder(tech, order.id, { to: "রহিম" });
    assert.equal(delivered.status, "delivered");

    // সংশোধন: কারণ ছাড়া নয়
    await assert.rejects(() => svc.reopenOrder(doc1, order.id, "x"));
    await svc.reopenOrder(doc1, order.id, "ভুল মান লেখা হয়েছিল");
    await svc.saveResults(tech, order.id, { values: { hb: "14" }, submit: true });
    const v2order = await svc.approveOrder(doc2, order.id);
    assert.equal(v2order.currentVersion, 2);

    // আগের সংস্করণ অক্ষত
    const v1again = await models.LabReportVersion.findOne({ clinicId: A.clinicId, version: 1 }).lean();
    assert.equal(v1again.results[0].value, "6.5");
    const v2 = await models.LabReportVersion.findOne({ clinicId: A.clinicId, version: 2 }).lean();
    assert.equal(v2.results[0].value, "14");
    assert.equal(v2.reason, "ভুল মান লেখা হয়েছিল");
    assert.notEqual(v1.verifyCode, v2.verifyCode);
  } finally {
    await cleanup(mongoose);
  }
});

test("ল্যাব: ক্লিনিক A এর অর্ডারে ক্লিনিক B কিছু করতে পারে না", opts, async () => {
  const { mongoose, models, svc } = await setup();
  try {
    const A = await seedClinic(models, mongoose);
    const B = await seedClinic(models, mongoose);
    const [orderA] = await svc.createManualOrders(A.ctx("t", "T"), { patientId: String(A.patient._id), testIds: [String(A.cbc._id)] });

    await assert.rejects(() => svc.collectSample(B.ctx("t2", "T2"), orderA.id), /পাওয়া যায়নি/);
    await assert.rejects(() => svc.saveResults(B.ctx("t2", "T2"), orderA.id, { values: {} }), /পাওয়া যায়নি/);
    // B এর টেস্ট দিয়ে A এর রোগীর অর্ডার হয় না
    await assert.rejects(() => svc.createManualOrders(A.ctx("t", "T"), { patientId: String(A.patient._id), testIds: [String(B.cbc._id)] }), /টেস্ট/);
    assert.equal(await models.LabOrder.countDocuments({ clinicId: B.clinicId }), 0);
  } finally {
    await cleanup(mongoose);
  }
});
