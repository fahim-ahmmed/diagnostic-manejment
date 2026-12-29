// ডেলিভারি রেকর্ড সার্ভার সার্ভিস (মডিউল delivery; inpatient-এর ওপর নির্ভরশীল)
import mongoose from "mongoose";
import { scoped } from "../db/scoped.js";
import { badRequest, notFound } from "../errors.js";
import { writeAudit } from "../audit.js";
import { todayDhaka } from "../opd/dates.js";
import Admission from "../models/Admission.js";
import Doctor from "../models/Doctor.js";
import DeliveryRecord from "../models/DeliveryRecord.js";
import { serializeDelivery } from "./serialize.js";

function assertId(id, label = "আইডি") {
  if (!mongoose.isValidObjectId(String(id || ""))) throw badRequest("invalid_id", `${label} সঠিক নয়`);
}

export async function listDeliveries(clinicId, { q, type, page = 1, limit = 50 } = {}) {
  const filter = {};
  if (type) filter.type = type;
  if (q && String(q).trim()) {
    const safe = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(safe, "i");
    filter.$or = [{ admissionNo: re }, { "mother.name": re }, { "mother.phone": re }, { doctorName: re }];
  }
  const p = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const ds = scoped(DeliveryRecord, clinicId);
  const [docs, total] = await Promise.all([
    ds.find(filter).sort({ deliveredAt: -1 }).skip((p - 1) * lim).limit(lim).lean(),
    ds.countDocuments(filter),
  ]);
  return { deliveries: docs.map(serializeDelivery), total, page: p, pages: Math.max(1, Math.ceil(total / lim)) };
}

export async function getDelivery(clinicId, id) {
  assertId(id, "ডেলিভারি আইডি");
  const doc = await scoped(DeliveryRecord, clinicId).findById(id).lean();
  if (!doc) throw notFound("delivery_not_found", "ডেলিভারি রেকর্ড পাওয়া যায়নি");
  return serializeDelivery(doc);
}

export async function createDelivery(ctx, data) {
  const { clinicId } = ctx;
  assertId(data.admissionId, "ভর্তি আইডি");

  const adm = await scoped(Admission, clinicId).findById(data.admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");

  let doctorName = data.doctorName || adm.doctorName || "";
  let doctorId = data.doctorId || adm.doctorId || null;
  if (data.doctorId) {
    assertId(data.doctorId, "ডাক্তার আইডি");
    const doc = await scoped(Doctor, clinicId).findById(data.doctorId).lean();
    if (!doc) throw notFound("doctor_not_found", "ডাক্তার পাওয়া যায়নি");
    doctorName = doc.name;
    doctorId = doc._id;
  }

  const deliveredAt = data.deliveredAt ? new Date(data.deliveredAt) : new Date();
  const date = todayDhaka(deliveredAt);
  const canBill = data.billToAdmission !== false && adm.status === "admitted";

  const created = await scoped(DeliveryRecord, clinicId).create({
    admissionId: adm._id,
    admissionNo: adm.admissionNo,
    patientId: adm.patientId,
    mother: {
      patientNo: adm.patient?.patientNo || "",
      name: adm.patient?.name || "",
      age: adm.patient?.age ?? 0,
      ageUnit: adm.patient?.ageUnit || "year",
      phone: adm.patient?.phone || "",
      address: adm.patient?.address || "",
      guardianName: adm.guardian?.name || "",
    },
    type: data.type,
    deliveredAt,
    date,
    doctorId,
    doctorName,
    assistantName: data.assistantName || "",
    anaesthetistName: data.anaesthetistName || "",
    motherCondition: data.motherCondition || "",
    complications: data.complications || "",
    babies: data.babies,
    packageName: data.packageName || "",
    packagePrice: data.packagePrice || 0,
    extraCharges: data.extraCharges || [],
    billedToAdmission: canBill && ((data.packagePrice || 0) > 0 || (data.extraCharges || []).length > 0),
    note: data.note || "",
    createdBy: ctx.user?.id || "",
    createdByName: ctx.user?.name || "",
  });

  // ডেলিভারি প্যাকেজ ও বাড়তি চার্জ ভর্তির চার্জ তালিকায় যোগ করা
  if (canBill) {
    const newCharges = [];
    if ((data.packagePrice || 0) > 0) {
      newCharges.push({
        date,
        type: "delivery_package",
        name: data.packageName || (data.type === "c_section" ? "সিজারিয়ান ডেলিভারি প্যাকেজ" : "নরমাল ডেলিভারি প্যাকেজ"),
        amount: data.packagePrice,
        qty: 1,
        refType: "delivery",
        refId: String(created._id),
        by: ctx.user?.id || "",
        byName: ctx.user?.name || "",
        at: new Date(),
      });
    }
    for (const ex of data.extraCharges || []) {
      newCharges.push({
        date,
        type: "service",
        name: ex.name,
        amount: ex.amount,
        qty: ex.qty || 1,
        refType: "delivery",
        refId: String(created._id),
        by: ctx.user?.id || "",
        byName: ctx.user?.name || "",
        at: new Date(),
      });
    }
    if (newCharges.length > 0) {
      await scoped(Admission, clinicId).updateOne(
        { _id: adm._id, status: "admitted" },
        { $push: { charges: { $each: newCharges } } }
      );
    }
  }

  const out = serializeDelivery(created);
  await writeAudit(ctx, {
    action: "delivery.create",
    entity: "delivery",
    entityId: out.id,
    after: { admissionNo: out.admissionNo, type: out.type, babies: out.babies.length, packagePrice: out.packagePrice },
  });
  return out;
}

export async function updateDelivery(ctx, id, data) {
  assertId(id, "ডেলিভারি আইডি");
  const ds = scoped(DeliveryRecord, ctx.clinicId);
  const before = await ds.findById(id).lean();
  if (!before) throw notFound("delivery_not_found", "ডেলিভারি রেকর্ড পাওয়া যায়নি");
  const updated = await ds.findOneAndUpdate({ _id: id }, { $set: data }, { new: true }).lean();
  const out = serializeDelivery(updated);
  await writeAudit(ctx, {
    action: "delivery.update",
    entity: "delivery",
    entityId: id,
    before: serializeDelivery(before),
    after: out,
  });
  return out;
}
