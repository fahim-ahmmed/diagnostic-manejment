// ইনপেশেন্ট সার্ভার সার্ভিস: ওয়ার্ড, বেড, ভর্তি, অগ্রিম, চার্জ, ট্রান্সফার, ডিসচার্জ ও সেটিংস।
// সব ডাটাবেস কোয়েরি scoped() দিয়ে; প্রতিটি রাষ্ট্র-পরিবর্তনকারী কাজে writeAudit।
import mongoose from "mongoose";
import { scoped } from "../db/scoped.js";
import { nextSequence } from "../db/counter.js";
import { isDuplicateKey } from "../db/errors.js";
import { badRequest, conflict, notFound } from "../errors.js";
import { writeAudit } from "../audit.js";
import { emit } from "../events/index.js";
import { getModuleSettings, saveModuleSettings } from "../settings/module-settings.js";
import { getActiveTemplate, saveTemplateVersion } from "../templates/service.js";
import { todayDhaka } from "../opd/dates.js";
import Ward from "../models/Ward.js";
import Bed from "../models/Bed.js";
import Admission from "../models/Admission.js";
import Patient from "../models/Patient.js";
import Doctor from "../models/Doctor.js";
import { buildBedStayCharges, calcFinalBill } from "./calc.js";
import { DEFAULT_INPATIENT_SETTINGS, normalizeInpatientSettings } from "./settings.js";
import { normalizeDischargeTemplate } from "./template-default.js";
import { createFinalBillInvoice } from "./final-bill.js";
import { serializeAdmission, serializeBed, serializeWard } from "./serialize.js";

function assertId(id, label = "আইডি") {
  if (!mongoose.isValidObjectId(String(id || ""))) throw badRequest("invalid_id", `${label} সঠিক নয়`);
}

function dhakaYear(date = new Date()) {
  return todayDhaka(date).slice(0, 4);
}

function eventCtx(ctx) {
  return { clinicId: ctx.clinicId, clinic: ctx.clinic, user: ctx.user };
}

// ---------- সেটিংস ও ডিসচার্জ টেমপ্লেট ----------

export async function getInpatientSettings(clinicId) {
  const raw = await getModuleSettings(clinicId, "inpatient", DEFAULT_INPATIENT_SETTINGS);
  return normalizeInpatientSettings(raw);
}

export async function updateInpatientSettings(ctx, input) {
  const current = await getInpatientSettings(ctx.clinicId);
  const merged = normalizeInpatientSettings({ ...current, ...input });
  const saved = await saveModuleSettings(ctx, "inpatient", merged);
  return normalizeInpatientSettings(saved);
}

export async function getDischargeTemplate(clinicId) {
  const tpl = await getActiveTemplate(clinicId, "discharge");
  return { ...tpl, config: normalizeDischargeTemplate(tpl.config) };
}

export async function saveDischargeTemplate(ctx, config) {
  const current = await getDischargeTemplate(ctx.clinicId);
  const next = normalizeDischargeTemplate({ ...current.config, ...config });
  return saveTemplateVersion(ctx, "discharge", next);
}

// ---------- ওয়ার্ড ও বেড ----------

export async function listWards(clinicId) {
  const docs = await scoped(Ward, clinicId).find({}).sort({ sortOrder: 1, name: 1 }).lean();
  return docs.map(serializeWard);
}

export async function createWard(ctx, data) {
  try {
    const doc = await scoped(Ward, ctx.clinicId).create({
      ...data,
      createdBy: ctx.user?.id || "",
    });
    const out = serializeWard(doc);
    await writeAudit(ctx, { action: "ward.create", entity: "ward", entityId: out.id, after: out });
    return out;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("ward_exists", "এই নামে ওয়ার্ড আগেই আছে");
    throw err;
  }
}

export async function updateWard(ctx, id, data) {
  assertId(id, "ওয়ার্ড আইডি");
  const ws = scoped(Ward, ctx.clinicId);
  const before = await ws.findById(id).lean();
  if (!before) throw notFound("ward_not_found", "ওয়ার্ড পাওয়া যায়নি");
  try {
    const updated = await ws.findOneAndUpdate({ _id: id }, { $set: data }, { new: true }).lean();
    if (data.name && data.name !== before.name) {
      await scoped(Bed, ctx.clinicId).updateMany({ wardId: id }, { $set: { wardName: data.name } });
    }
    const out = serializeWard(updated);
    await writeAudit(ctx, { action: "ward.update", entity: "ward", entityId: id, before: serializeWard(before), after: out });
    return out;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("ward_exists", "এই নামে ওয়ার্ড আগেই আছে");
    throw err;
  }
}

export async function deleteWard(ctx, id) {
  assertId(id, "ওয়ার্ড আইডি");
  const bedCount = await scoped(Bed, ctx.clinicId).countDocuments({ wardId: id });
  if (bedCount > 0) throw conflict("ward_has_beds", "এই ওয়ার্ডে বেড আছে; আগে বেড সরান বা ওয়ার্ড নিষ্ক্রিয় করুন");
  const before = await scoped(Ward, ctx.clinicId).findById(id).lean();
  if (!before) throw notFound("ward_not_found", "ওয়ার্ড পাওয়া যায়নি");
  await scoped(Ward, ctx.clinicId).deleteOne({ _id: id });
  await writeAudit(ctx, { action: "ward.delete", entity: "ward", entityId: id, before: serializeWard(before) });
  return { ok: true };
}

export async function listBeds(clinicId, { wardId, status, active } = {}) {
  const filter = {};
  if (wardId) {
    assertId(wardId, "ওয়ার্ড আইডি");
    filter.wardId = wardId;
  }
  if (status) filter.status = status;
  if (active === "1" || active === true) filter.active = true;
  if (active === "0" || active === false) filter.active = false;
  const docs = await scoped(Bed, clinicId).find(filter).sort({ wardName: 1, number: 1 }).lean();
  return docs.map(serializeBed);
}

export async function createBed(ctx, data) {
  assertId(data.wardId, "ওয়ার্ড আইডি");
  const ward = await scoped(Ward, ctx.clinicId).findById(data.wardId).lean();
  if (!ward) throw notFound("ward_not_found", "ওয়ার্ড পাওয়া যায়নি");
  try {
    const doc = await scoped(Bed, ctx.clinicId).create({
      ...data,
      wardName: ward.name,
      status: "available",
      currentAdmissionId: null,
      createdBy: ctx.user?.id || "",
    });
    const out = serializeBed(doc);
    await writeAudit(ctx, { action: "bed.create", entity: "bed", entityId: out.id, after: out });
    return out;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("bed_exists", "এই ওয়ার্ডে এই নম্বরের বেড আগেই আছে");
    throw err;
  }
}

export async function updateBed(ctx, id, data) {
  assertId(id, "বেড আইডি");
  const bs = scoped(Bed, ctx.clinicId);
  const before = await bs.findById(id).lean();
  if (!before) throw notFound("bed_not_found", "বেড পাওয়া যায়নি");

  if (data.status && data.status !== before.status) {
    if (before.status === "occupied") {
      throw conflict("bed_occupied", "ভর্তি রোগী থাকা অবস্থায় বেডের স্ট্যাটাস হাতে বদলানো যাবে না");
    }
    if (data.status === "occupied") {
      throw badRequest("invalid_bed_status", "ভর্তি প্রক্রিয়া ছাড়া বেড occupied করা যাবে না");
    }
  }

  try {
    const updated = await bs.findOneAndUpdate({ _id: id }, { $set: data }, { new: true }).lean();
    const out = serializeBed(updated);
    await writeAudit(ctx, { action: "bed.update", entity: "bed", entityId: id, before: serializeBed(before), after: out });
    return out;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("bed_exists", "এই ওয়ার্ডে এই নম্বরের বেড আগেই আছে");
    throw err;
  }
}

/** ইনপেশেন্ট হোম পেজের বেড ওভারভিউ বোর্ড */
export async function getBedOverview(clinicId) {
  const [wards, beds, activeAdmissions] = await Promise.all([
    scoped(Ward, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    scoped(Bed, clinicId).find({ active: true }).sort({ wardName: 1, number: 1 }).lean(),
    scoped(Admission, clinicId).find({ status: "admitted" }).sort({ admittedAt: -1 }).lean(),
  ]);

  const admById = new Map(activeAdmissions.map((a) => [String(a._id), serializeAdmission(a)]));
  const summary = { total: beds.length, available: 0, occupied: 0, cleaning: 0 };
  const byWard = new Map(wards.map((w) => [String(w._id), { ward: serializeWard(w), beds: [] }]));

  for (const b of beds) {
    if (b.status === "available") summary.available++;
    else if (b.status === "occupied") summary.occupied++;
    else if (b.status === "cleaning") summary.cleaning++;

    const sb = serializeBed(b);
    const occupant = sb.currentAdmissionId ? admById.get(sb.currentAdmissionId) || null : null;
    const item = { ...sb, admission: occupant };
    const bucket = byWard.get(sb.wardId);
    if (bucket) bucket.beds.push(item);
    else byWard.set(sb.wardId, { ward: { id: sb.wardId, name: sb.wardName || "অন্যান্য" }, beds: [item] });
  }

  return {
    summary,
    wards: [...byWard.values()],
    activeAdmissions: activeAdmissions.map(serializeAdmission),
  };
}

// ---------- ভর্তি (Admission) ----------

export async function listAdmissions(clinicId, { status, q, page = 1, limit = 50 } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (q && String(q).trim()) {
    const safe = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(safe, "i");
    filter.$or = [
      { admissionNo: re },
      { "patient.name": re },
      { "patient.phone": re },
      { "patient.patientNo": re },
      { bedLabel: re },
    ];
  }
  const p = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const as = scoped(Admission, clinicId);
  const [docs, total] = await Promise.all([
    as.find(filter).sort({ admittedAt: -1 }).skip((p - 1) * lim).limit(lim).lean(),
    as.countDocuments(filter),
  ]);
  return { admissions: docs.map(serializeAdmission), total, page: p, pages: Math.max(1, Math.ceil(total / lim)) };
}

export async function getAdmissionDetail(clinicId, id) {
  assertId(id, "ভর্তি আইডি");
  const doc = await scoped(Admission, clinicId).findById(id).lean();
  if (!doc) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  const admission = serializeAdmission(doc);
  const settings = await getInpatientSettings(clinicId);
  const stays = buildBedStayCharges({
    admittedAt: admission.admittedAt,
    dischargedAt: admission.dischargedAt,
    currentBed: { bedId: admission.bedId, bedLabel: admission.bedLabel, dailyCharge: admission.dailyCharge },
    transfers: admission.transfers,
    mode: admission.bedBillingMode || settings.bedBillingMode,
    graceMinutes: settings.per24hGraceMinutes,
  });
  const billPreview = calcFinalBill({
    bedRows: stays.rows,
    charges: admission.charges,
    advances: admission.advances,
    discountPercent: admission.discount?.percent || 0,
    taxPercent: 0,
  });
  return { admission, stays, billPreview, settings };
}

/**
 * রোগী ভর্তি: বেড পারমাণবিকভাবে (atomic findOneAndUpdate) occupy করে।
 * সমান্তরাল দুটি রিকোয়েস্ট একই বেড চাইলে মাত্র একটি সফল হবে; দ্বিতীয়টি 409 conflict পাবে।
 */
export async function admitPatient(ctx, data) {
  const { clinicId } = ctx;
  assertId(data.patientId, "রোগী আইডি");
  assertId(data.bedId, "বেড আইডি");
  assertId(data.doctorId, "ডাক্তার আইডি");

  const [patient, doctor, settings] = await Promise.all([
    scoped(Patient, clinicId).findById(data.patientId).lean(),
    scoped(Doctor, clinicId).findById(data.doctorId).lean(),
    getInpatientSettings(clinicId),
  ]);
  if (!patient) throw notFound("patient_not_found", "রোগী পাওয়া যায়নি");
  if (!doctor) throw notFound("doctor_not_found", "ডাক্তার পাওয়া যায়নি");

  const admittedAt = data.admittedAt ? new Date(data.admittedAt) : new Date();
  const admissionObjectId = new mongoose.Types.ObjectId();

  // পারমাণবিক বেড বুকিং: শুধু active=true ও status='available' হলেই occupied হবে
  const occupiedBed = await scoped(Bed, clinicId)
    .findOneAndUpdate(
      { _id: data.bedId, active: true, status: "available" },
      { $set: { status: "occupied", currentAdmissionId: admissionObjectId } },
      { new: true }
    )
    .lean();

  if (!occupiedBed) {
    const exists = await scoped(Bed, clinicId).findById(data.bedId).lean();
    if (!exists) throw notFound("bed_not_found", "বেড পাওয়া যায়নি");
    throw conflict("bed_not_available", "বেডটি বর্তমানে খালি নেই");
  }

  try {
    const year = dhakaYear(admittedAt);
    const seq = await nextSequence(clinicId, `admission:${year}`);
    const admissionNo = `ADM-${year}-${String(seq).padStart(6, "0")}`;
    const bedLabel = occupiedBed.wardName ? `${occupiedBed.wardName} / ${occupiedBed.number}` : occupiedBed.number;

    const advances = [];
    if (data.initialAdvance && data.initialAdvance.amount > 0) {
      const rSeq = await nextSequence(clinicId, `advance:${year}`);
      advances.push({
        receiptNo: `ADV-${year}-${String(rSeq).padStart(6, "0")}`,
        amount: data.initialAdvance.amount,
        method: data.initialAdvance.method || "cash",
        txnRef: data.initialAdvance.txnRef || "",
        date: todayDhaka(admittedAt),
        note: data.initialAdvance.note || "ভর্তির সময় অগ্রিম",
        by: ctx.user?.id || "",
        byName: ctx.user?.name || "",
        at: new Date(),
      });
    }

    const created = await scoped(Admission, clinicId).create({
      _id: admissionObjectId,
      admissionNo,
      admissionSeq: seq,
      patientId: patient._id,
      patient: {
        patientNo: patient.patientNo || "",
        name: patient.name,
        age: patient.age ?? 0,
        ageUnit: patient.ageUnit || "year",
        gender: patient.gender || "other",
        phone: patient.phone || "",
        address: patient.address || "",
      },
      bedId: occupiedBed._id,
      wardId: occupiedBed.wardId,
      bedLabel,
      dailyCharge: occupiedBed.dailyCharge,
      doctorId: doctor._id,
      doctorName: doctor.name,
      provisionalDiagnosis: data.provisionalDiagnosis || "",
      guardian: {
        name: data.guardian?.name || patient.guardianName || "",
        phone: data.guardian?.phone || "",
        relation: data.guardian?.relation || "",
      },
      admittedAt,
      status: "admitted",
      advances,
      charges: [],
      transfers: [],
      bedBillingMode: settings.bedBillingMode,
      note: data.note || "",
      createdBy: ctx.user?.id || "",
      createdByName: ctx.user?.name || "",
    });

    const out = serializeAdmission(created);
    await writeAudit(ctx, {
      action: "admission.create",
      entity: "admission",
      entityId: out.id,
      after: { admissionNo: out.admissionNo, patientNo: out.patient.patientNo, bedLabel, doctorName: out.doctorName },
    });
    return out;
  } catch (err) {
    // ভর্তি তৈরিতে ব্যর্থ হলে বেড ফিরিয়ে available করা
    await scoped(Bed, clinicId)
      .updateOne({ _id: occupiedBed._id, currentAdmissionId: admissionObjectId }, { $set: { status: "available", currentAdmissionId: null } })
      .catch(() => {});
    throw err;
  }
}

export async function updateAdmission(ctx, id, data) {
  assertId(id, "ভর্তি আইডি");
  const as = scoped(Admission, ctx.clinicId);
  const before = await as.findById(id).lean();
  if (!before) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (before.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জের পর ভর্তির তথ্য বদলানো যাবে না");

  const updated = await as.findOneAndUpdate({ _id: id, status: "admitted" }, { $set: data }, { new: true }).lean();
  const out = serializeAdmission(updated);
  await writeAudit(ctx, {
    action: "admission.update",
    entity: "admission",
    entityId: id,
    before: { provisionalDiagnosis: before.provisionalDiagnosis, guardian: before.guardian, note: before.note },
    after: { provisionalDiagnosis: out.provisionalDiagnosis, guardian: out.guardian, note: out.note },
  });
  return out;
}

// ---------- অগ্রিম (Advance) ----------

export async function addAdvance(ctx, admissionId, data) {
  assertId(admissionId, "ভর্তি আইডি");
  const as = scoped(Admission, ctx.clinicId);
  const adm = await as.findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জ হয়ে যাওয়া ভর্তিতে অগ্রিম নেওয়া যাবে না");

  const now = new Date();
  const year = dhakaYear(now);
  const seq = await nextSequence(ctx.clinicId, `advance:${year}`);
  const advance = {
    receiptNo: `ADV-${year}-${String(seq).padStart(6, "0")}`,
    amount: data.amount,
    method: data.method || "cash",
    txnRef: data.txnRef || "",
    date: todayDhaka(now),
    note: data.note || "",
    by: ctx.user?.id || "",
    byName: ctx.user?.name || "",
    at: now,
  };

  const updated = await as
    .findOneAndUpdate({ _id: admissionId, status: "admitted" }, { $push: { advances: advance } }, { new: true })
    .lean();
  if (!updated) throw conflict("admission_closed", "ভর্তি আর সক্রিয় নেই");

  await writeAudit(ctx, {
    action: "admission.advance",
    entity: "admission",
    entityId: admissionId,
    after: { receiptNo: advance.receiptNo, amount: advance.amount, method: advance.method },
  });
  return { admission: serializeAdmission(updated), advance };
}

// ---------- ম্যানুয়াল চার্জ (শুধু ডিসচার্জের আগে সম্পাদনাযোগ্য) ----------

export async function addCharge(ctx, admissionId, data) {
  assertId(admissionId, "ভর্তি আইডি");
  const as = scoped(Admission, ctx.clinicId);
  const adm = await as.findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জের পর চার্জ যোগ করা যাবে না");

  const now = new Date();
  const charge = {
    date: data.date || todayDhaka(now),
    type: data.type,
    name: data.name,
    amount: data.amount,
    qty: data.qty || 1,
    refType: data.refType || "",
    refId: data.refId || "",
    note: data.note || "",
    by: ctx.user?.id || "",
    byName: ctx.user?.name || "",
    at: now,
  };

  const updated = await as
    .findOneAndUpdate({ _id: admissionId, status: "admitted" }, { $push: { charges: charge } }, { new: true })
    .lean();
  if (!updated) throw conflict("admission_closed", "ভর্তি আর সক্রিয় নেই");

  await writeAudit(ctx, {
    action: "admission.charge_add",
    entity: "admission",
    entityId: admissionId,
    after: { type: charge.type, name: charge.name, amount: charge.amount, qty: charge.qty },
  });
  return serializeAdmission(updated);
}

export async function updateCharge(ctx, admissionId, data) {
  assertId(admissionId, "ভর্তি আইডি");
  assertId(data.chargeId, "চার্জ আইডি");
  const as = scoped(Admission, ctx.clinicId);
  const adm = await as.findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জের পর চার্জ এডিট করা যাবে না");

  const existing = (adm.charges || []).find((c) => String(c._id) === String(data.chargeId));
  if (!existing) throw notFound("charge_not_found", "চার্জ পাওয়া যায়নি");

  const $set = {};
  for (const k of ["date", "type", "name", "amount", "qty", "note"]) {
    if (data[k] !== undefined) $set[`charges.$.${k}`] = data[k];
  }
  const updated = await as
    .findOneAndUpdate({ _id: admissionId, status: "admitted", "charges._id": data.chargeId }, { $set }, { new: true })
    .lean();
  if (!updated) throw conflict("admission_closed", "চার্জ আপডেট করা যায়নি");

  await writeAudit(ctx, {
    action: "admission.charge_update",
    entity: "admission",
    entityId: admissionId,
    before: { name: existing.name, amount: existing.amount, qty: existing.qty },
    after: data,
  });
  return serializeAdmission(updated);
}

export async function deleteCharge(ctx, admissionId, chargeId) {
  assertId(admissionId, "ভর্তি আইডি");
  assertId(chargeId, "চার্জ আইডি");
  const as = scoped(Admission, ctx.clinicId);
  const adm = await as.findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জের পর চার্জ মোছা যাবে না");

  const existing = (adm.charges || []).find((c) => String(c._id) === String(chargeId));
  if (!existing) throw notFound("charge_not_found", "চার্জ পাওয়া যায়নি");

  const updated = await as
    .findOneAndUpdate({ _id: admissionId, status: "admitted" }, { $pull: { charges: { _id: chargeId } } }, { new: true })
    .lean();
  await writeAudit(ctx, {
    action: "admission.charge_delete",
    entity: "admission",
    entityId: admissionId,
    before: { name: existing.name, amount: existing.amount, qty: existing.qty },
  });
  return serializeAdmission(updated);
}

// ---------- বেড/ওয়ার্ড স্থানান্তর (Transfer) ----------

export async function transferBed(ctx, admissionId, { toBedId, transferredAt, reason = "" }) {
  assertId(admissionId, "ভর্তি আইডি");
  assertId(toBedId, "নতুন বেড আইডি");
  const { clinicId } = ctx;
  const as = scoped(Admission, clinicId);
  const bs = scoped(Bed, clinicId);

  const adm = await as.findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জ হয়ে যাওয়া রোগী স্থানান্তর করা যাবে না");
  if (String(adm.bedId) === String(toBedId)) throw badRequest("same_bed", "রোগী ইতিমধ্যেই এই বেডে আছেন");

  const at = transferredAt ? new Date(transferredAt) : new Date();
  if (at.getTime() < new Date(adm.admittedAt).getTime()) {
    throw badRequest("invalid_transfer_time", "স্থানান্তরের সময় ভর্তির সময়ের আগে হতে পারে না");
  }

  // পারমাণবিকভাবে নতুন বেড দখল
  const newBed = await bs
    .findOneAndUpdate(
      { _id: toBedId, active: true, status: "available" },
      { $set: { status: "occupied", currentAdmissionId: adm._id } },
      { new: true }
    )
    .lean();

  if (!newBed) {
    const exists = await bs.findById(toBedId).lean();
    if (!exists) throw notFound("bed_not_found", "নতুন বেড পাওয়া যায়নি");
    throw conflict("bed_not_available", "নতুন বেডটি খালি নেই");
  }

  const newBedLabel = newBed.wardName ? `${newBed.wardName} / ${newBed.number}` : newBed.number;
  const transferRecord = {
    fromBedId: adm.bedId,
    fromWardId: adm.wardId,
    fromBedLabel: adm.bedLabel,
    fromDailyCharge: adm.dailyCharge,
    toBedId: newBed._id,
    toWardId: newBed.wardId,
    toBedLabel: newBedLabel,
    toDailyCharge: newBed.dailyCharge,
    transferredAt: at,
    reason,
    by: ctx.user?.id || "",
    byName: ctx.user?.name || "",
  };

  try {
    const updated = await as
      .findOneAndUpdate(
        { _id: admissionId, status: "admitted" },
        {
          $set: {
            bedId: newBed._id,
            wardId: newBed.wardId,
            bedLabel: newBedLabel,
            dailyCharge: newBed.dailyCharge,
          },
          $push: { transfers: transferRecord },
        },
        { new: true }
      )
      .lean();

    if (!updated) throw conflict("admission_closed", "ভর্তি আর সক্রিয় নেই");

    // পুরনো বেড পরিষ্কারের অবস্থায় মুক্ত
    await bs.updateOne({ _id: adm.bedId }, { $set: { status: "cleaning", currentAdmissionId: null } });

    const out = serializeAdmission(updated);
    await writeAudit(ctx, {
      action: "admission.transfer",
      entity: "admission",
      entityId: admissionId,
      before: { bedLabel: adm.bedLabel, dailyCharge: adm.dailyCharge },
      after: { bedLabel: newBedLabel, dailyCharge: newBed.dailyCharge, reason },
    });
    return out;
  } catch (err) {
    // ব্যর্থ হলে নতুন বেড আবার available করা
    await bs
      .updateOne({ _id: newBed._id, currentAdmissionId: adm._id }, { $set: { status: "available", currentAdmissionId: null } })
      .catch(() => {});
    throw err;
  }
}

// ---------- ডিসচার্জ প্রিভিউ ও চূড়ান্ত ডিসচার্জ ----------

export async function previewDischarge(ctx, admissionId, { dischargedAt, discountPercent = 0 } = {}) {
  assertId(admissionId, "ভর্তি আইডি");
  const { clinicId, clinic } = ctx;
  const adm = await scoped(Admission, clinicId).findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");

  const settings = await getInpatientSettings(clinicId);
  const endAt = dischargedAt ? new Date(dischargedAt) : new Date();
  const stays = buildBedStayCharges({
    admittedAt: adm.admittedAt,
    dischargedAt: endAt,
    currentBed: { bedId: adm.bedId, bedLabel: adm.bedLabel, dailyCharge: adm.dailyCharge },
    transfers: adm.transfers,
    mode: adm.bedBillingMode || settings.bedBillingMode,
    graceMinutes: settings.per24hGraceMinutes,
  });
  const taxPercent = clinic?.settings?.taxPercent || 0;
  const bill = calcFinalBill({
    bedRows: stays.rows,
    charges: adm.charges,
    advances: adm.advances,
    discountPercent,
    taxPercent,
  });

  return { admission: serializeAdmission(adm), stays, bill, settings };
}

export async function dischargeAdmission(ctx, admissionId, data) {
  assertId(admissionId, "ভর্তি আইডি");
  const { clinicId, clinic } = ctx;
  const as = scoped(Admission, clinicId);
  const adm = await as.findById(admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("already_discharged", "এই রোগী আগেই ডিসচার্জ হয়ে গেছেন");

  const settings = await getInpatientSettings(clinicId);
  const dischargedAt = data.dischargedAt ? new Date(data.dischargedAt) : new Date();
  if (dischargedAt.getTime() < new Date(adm.admittedAt).getTime()) {
    throw badRequest("invalid_discharge_time", "ডিসচার্জের সময় ভর্তির সময়ের আগে হতে পারে না");
  }

  const discountPercent = Number(data.discountPercent) || 0;
  let discountDoctor = null;
  if (discountPercent > 0) {
    if (settings.requireDiscountDoctor && !data.discountDoctorId) {
      throw badRequest("discount_doctor_required", "ডিসকাউন্ট দিলে কোন ডাক্তার দিয়েছেন তা বাছাই করা বাধ্যতামূলক");
    }
    if (data.discountDoctorId) {
      assertId(data.discountDoctorId, "ডিসকাউন্ট ডাক্তার আইডি");
      discountDoctor = await scoped(Doctor, clinicId).findById(data.discountDoctorId).lean();
      if (!discountDoctor) throw notFound("doctor_not_found", "ডিসকাউন্ট ডাক্তার পাওয়া যায়নি");
    }
  }

  const stays = buildBedStayCharges({
    admittedAt: adm.admittedAt,
    dischargedAt,
    currentBed: { bedId: adm.bedId, bedLabel: adm.bedLabel, dailyCharge: adm.dailyCharge },
    transfers: adm.transfers,
    mode: adm.bedBillingMode || settings.bedBillingMode,
    graceMinutes: settings.per24hGraceMinutes,
  });

  const taxPercent = clinic?.settings?.taxPercent || 0;
  const bill = calcFinalBill({
    bedRows: stays.rows,
    charges: adm.charges,
    advances: adm.advances,
    discountPercent,
    taxPercent,
  });

  // Phase 4 সিম দিয়ে চূড়ান্ত ইনভয়েস তৈরি (service আইটেম + অগ্রিম payments)
  const invoice = await createFinalBillInvoice(ctx, {
    idempotencyKey: `discharge:${admissionId}`,
    patientId: String(adm.patientId),
    items: bill.invoiceItems.length
      ? bill.invoiceItems
      : [{ type: "service", name: `ভর্তি বিল (${adm.admissionNo})`, unitPrice: 0, qty: 1 }],
    discountPercent,
    discountDoctorId: discountDoctor ? String(discountDoctor._id) : undefined,
    discountReason: data.discountReason || "",
    payments: bill.invoicePayments,
    note: `ইনপেশেন্ট চূড়ান্ত বিল (${adm.admissionNo})${bill.refundDue > 0 ? ` · রোগীকে ফেরত প্রাপ্য: ${bill.refundDue} পয়সা` : ""}`,
  });

  const finalInvoiceId = invoice?.id || invoice?._id || null;
  const finalInvoiceNo = invoice?.invoiceNo || "";

  const updated = await as
    .findOneAndUpdate(
      { _id: admissionId, status: "admitted" },
      {
        $set: {
          status: data.status || "discharged",
          dischargedAt,
          dischargeNote: data.dischargeNote || "",
          dischargeSummary: data.dischargeSummary || {},
          discount: {
            percent: discountPercent,
            amount: bill.discountAmount,
            doctorId: discountDoctor ? discountDoctor._id : null,
            doctorName: discountDoctor ? discountDoctor.name : "",
            reason: data.discountReason || "",
          },
          finalBillSummary: {
            bedChargesTotal: bill.bedChargesTotal,
            manualChargesTotal: bill.manualChargesTotal,
            subtotal: bill.subtotal,
            discountPercent: bill.discountPercent,
            discountAmount: bill.discountAmount,
            taxPercent: bill.taxPercent,
            taxAmount: bill.taxAmount,
            total: bill.total,
            advancesTotal: bill.advancesTotal,
            due: bill.due,
            refundDue: bill.refundDue,
          },
          finalInvoiceId,
          finalInvoiceNo,
          dischargedBy: ctx.user?.id || "",
          dischargedByName: ctx.user?.name || "",
        },
      },
      { new: true }
    )
    .lean();

  // বেড মুক্ত করে cleaning স্ট্যাটাসে পাঠানো
  await scoped(Bed, clinicId).updateOne(
    { _id: adm.bedId, currentAdmissionId: adm._id },
    { $set: { status: "cleaning", currentAdmissionId: null } }
  );

  const out = serializeAdmission(updated);
  await writeAudit(ctx, {
    action: "admission.discharge",
    entity: "admission",
    entityId: admissionId,
    before: { status: "admitted", bedLabel: adm.bedLabel },
    after: {
      status: out.status,
      finalInvoiceId: out.finalInvoiceId,
      finalInvoiceNo: out.finalInvoiceNo,
      total: bill.total,
      due: bill.due,
      refundDue: bill.refundDue,
    },
    note: data.dischargeNote || "",
  });

  await emit("admission.discharged", { ctx: eventCtx(ctx), admission: out, invoice });
  return { admission: out, invoice, bill, stays };
}
