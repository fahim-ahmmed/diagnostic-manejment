import test from "node:test";
import assert from "node:assert/strict";

const URI = process.env.MONGODB_URI_TEST;

if (!URI) {
  test("inpatient integration (skipped: MONGODB_URI_TEST not set)", { skip: "Set MONGODB_URI_TEST to run" }, () => {});
} else {
  const mongoose = (await import("mongoose")).default;
  const { scoped } = await import("../../src/lib/db/scoped.js");
  const { on, __resetEvents } = await import("../../src/lib/events/index.js");
  const Clinic = (await import("../../src/lib/models/Clinic.js")).default;
  const Patient = (await import("../../src/lib/models/Patient.js")).default;
  const Doctor = (await import("../../src/lib/models/Doctor.js")).default;
  const Ward = (await import("../../src/lib/models/Ward.js")).default;
  const Bed = (await import("../../src/lib/models/Bed.js")).default;
  const Admission = (await import("../../src/lib/models/Admission.js")).default;
  const DeliveryRecord = (await import("../../src/lib/models/DeliveryRecord.js")).default;
  const OtBooking = (await import("../../src/lib/models/OtBooking.js")).default;
  const {
    createWard,
    createBed,
    admitPatient,
    addAdvance,
    addCharge,
    transferBed,
    dischargeAdmission,
  } = await import("../../src/lib/inpatient/service.js");
  const { createDelivery, listDeliveries } = await import("../../src/lib/inpatient/delivery-service.js");
  const { createOtBooking, listOtBookings } = await import("../../src/lib/inpatient/ot-service.js");
  const { setFinalBillCreator, resetFinalBillCreator } = await import("../../src/lib/inpatient/final-bill.js");
  const { hasModules } = await import("../../src/lib/inpatient/route.js");

  await mongoose.connect(URI);

  let clinicA, clinicB, ctxA, ctxB, patientA, doctorA, wardA, bedA1, bedA2;

  test.before(async () => {
    const suffix = Date.now().toString(36);
    clinicA = await Clinic.create({
      name: "Clinic A",
      slug: `inpa-${suffix}`,
      modules: { billing: true, inpatient: true, delivery: true, ot: true },
    });
    clinicB = await Clinic.create({
      name: "Clinic B",
      slug: `inpb-${suffix}`,
      modules: { billing: true, inpatient: false, delivery: true, ot: true },
    });
    ctxA = { clinicId: String(clinicA._id), clinic: clinicA.toObject(), user: { id: "uA", name: "Admin A", role: "clinic_admin" }, role: "clinic_admin" };
    ctxB = { clinicId: String(clinicB._id), clinic: clinicB.toObject(), user: { id: "uB", name: "Admin B", role: "clinic_admin" }, role: "clinic_admin" };

    patientA = await scoped(Patient, ctxA.clinicId).create({
      patientNo: `PA-${suffix}`,
      patientSeq: 1,
      name: "রহিম",
      age: 32,
      ageUnit: "year",
      gender: "male",
      phone: "01700000001",
    });
    doctorA = await scoped(Doctor, ctxA.clinicId).create({ name: "ডা. করিম", visitFee: 50000 });
    wardA = await createWard(ctxA, { name: `Ward-${suffix}`, floor: "2F", type: "general" });
    bedA1 = await createBed(ctxA, { wardId: wardA.id, number: "101", type: "general", dailyCharge: 100000 });
    bedA2 = await createBed(ctxA, { wardId: wardA.id, number: "102", type: "cabin", dailyCharge: 250000 });
  });

  test.after(async () => {
    resetFinalBillCreator();
    const cids = [clinicA?._id, clinicB?._id].filter(Boolean);
    for (const M of [Ward, Bed, Admission, DeliveryRecord, OtBooking, Patient, Doctor]) {
      await M.deleteMany({ clinicId: { $in: cids } });
    }
    await Clinic.deleteMany({ _id: { $in: cids } });
    await mongoose.disconnect();
  });

  test("সমান্তরাল ভর্তি রিকোয়েস্টে একই বেড ডাবল-বুক হওয়া অসম্ভব (atomic occupy)", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        admitPatient(ctxA, {
          patientId: String(patientA._id),
          bedId: bedA1.id,
          doctorId: String(doctorA._id),
          provisionalDiagnosis: "জ্বর",
        })
      )
    );
    const ok = attempts.filter((r) => r.status === "fulfilled");
    const failed = attempts.filter((r) => r.status === "rejected");
    assert.equal(ok.length, 1);
    assert.equal(failed.length, 5);
  });

  test("টেন্যান্ট আইসোলেশন: ক্লিনিক B, ক্লিনিক A-র ভর্তি/বেড/ডেলিভারি/OT দেখতে বা বদলাতে পারে না", async () => {
    const listA = await scoped(Admission, ctxA.clinicId).find({}).lean();
    assert.ok(listA.length >= 1);
    const admA = listA[0];

    const listB = await scoped(Admission, ctxB.clinicId).find({}).lean();
    assert.equal(listB.length, 0);

    await assert.rejects(() => addAdvance(ctxB, String(admA._id), { amount: 50000, method: "cash" }));
    await assert.rejects(() => addCharge(ctxB, String(admA._id), { type: "nursing", name: "x", amount: 10000, qty: 1 }));

    await createDelivery(ctxA, {
      admissionId: String(admA._id),
      type: "normal",
      babies: [{ gender: "female", weightGrams: 3100, outcome: "live", condition: "ভালো" }],
      packageName: "নরমাল প্যাকেজ",
      packagePrice: 1500000,
    });
    const delB = await listDeliveries(ctxB.clinicId);
    assert.equal(delB.deliveries.length, 0);

    await createOtBooking(ctxA, {
      admissionId: String(admA._id),
      date: "2026-06-01",
      startTime: "10:00",
      endTime: "11:00",
      procedure: "Appendectomy",
      chargeAmount: 800000,
    });
    const otB = await listOtBookings(ctxB.clinicId);
    assert.equal(otB.length, 0);
  });

  test("মডিউল ডিপেন্ডেন্সি: inpatient বন্ধ থাকলে delivery/ot অনুমোদিত নয় (404 গার্ড)", () => {
    assert.equal(hasModules(ctxB.clinic, ["inpatient", "delivery"]), false);
    assert.equal(hasModules(ctxB.clinic, ["inpatient", "ot"]), false);
    assert.equal(hasModules(ctxA.clinic, ["inpatient", "delivery"]), true);
  });

  test("ট্রান্সফার + ডিসচার্জ (billing seam মক) + বেড cleaning + admission.discharged ইভেন্ট", async () => {
    const [admA] = await scoped(Admission, ctxA.clinicId).find({ status: "admitted" }).lean();
    await addAdvance(ctxA, String(admA._id), { amount: 500000, method: "cash" });
    await transferBed(ctxA, String(admA._id), { toBedId: bedA2.id, reason: "কেবিনে স্থানান্তর" });

    const oldBed = await scoped(Bed, ctxA.clinicId).findById(bedA1.id).lean();
    assert.equal(oldBed.status, "cleaning");

    let seamPayload = null;
    setFinalBillCreator(async (_ctx, payload) => {
      seamPayload = payload;
      return { id: String(new mongoose.Types.ObjectId()), invoiceNo: "FDC-2026-999999" };
    });

    __resetEvents();
    globalThis.__eventsRegistered = true;
    const events = [];
    on("admission.discharged", (p) => events.push(p));

    const res = await dischargeAdmission(ctxA, String(admA._id), {
      status: "discharged",
      dischargeNote: "সুস্থ",
      discountPercent: 10,
      discountDoctorId: String(doctorA._id),
    });

    assert.ok(seamPayload);
    assert.equal(res.admission.status, "discharged");
    assert.equal(res.admission.finalInvoiceNo, "FDC-2026-999999");
    assert.equal(events.length, 1);

    const freedBed = await scoped(Bed, ctxA.clinicId).findById(bedA2.id).lean();
    assert.equal(freedBed.status, "cleaning");
  });
}
