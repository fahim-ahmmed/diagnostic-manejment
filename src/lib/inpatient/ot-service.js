// অপারেশন থিয়েটার (OT) বুকিং সার্ভার সার্ভিস (মডিউল ot; inpatient-এর ওপর নির্ভরশীল)
import mongoose from "mongoose";
import { scoped } from "../db/scoped.js";
import { badRequest, conflict, notFound } from "../errors.js";
import { writeAudit } from "../audit.js";
import Admission from "../models/Admission.js";
import Doctor from "../models/Doctor.js";
import OtBooking from "../models/OtBooking.js";
import { timesOverlap } from "./calc.js";
import { serializeOtBooking } from "./serialize.js";

function assertId(id, label = "আইডি") {
  if (!mongoose.isValidObjectId(String(id || ""))) throw badRequest("invalid_id", `${label} সঠিক নয়`);
}

async function assertNoRoomConflict(clinicId, { date, otRoom, startTime, endTime, excludeId = null }) {
  const filter = { date, otRoom, status: { $in: ["scheduled", "in_progress"] } };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await scoped(OtBooking, clinicId).find(filter).lean();
  for (const b of existing) {
    if (timesOverlap(startTime, endTime, b.startTime, b.endTime)) {
      throw conflict("ot_slot_conflict", `${otRoom}-এ ${b.startTime}–${b.endTime} সময়ে আগেই বুকিং আছে (${b.procedure})`);
    }
  }
}

export async function listOtBookings(clinicId, { date, status, otRoom } = {}) {
  const filter = {};
  if (date) filter.date = date;
  if (status) filter.status = status;
  if (otRoom) filter.otRoom = otRoom;
  const docs = await scoped(OtBooking, clinicId).find(filter).sort({ date: 1, startTime: 1 }).lean();
  return docs.map(serializeOtBooking);
}

export async function getOtBooking(clinicId, id) {
  assertId(id, "OT বুকিং আইডি");
  const doc = await scoped(OtBooking, clinicId).findById(id).lean();
  if (!doc) throw notFound("ot_not_found", "OT বুকিং পাওয়া যায়নি");
  return serializeOtBooking(doc);
}

export async function createOtBooking(ctx, data) {
  const { clinicId } = ctx;
  assertId(data.admissionId, "ভর্তি আইডি");

  const adm = await scoped(Admission, clinicId).findById(data.admissionId).lean();
  if (!adm) throw notFound("admission_not_found", "ভর্তি রেকর্ড পাওয়া যায়নি");
  if (adm.status !== "admitted") throw conflict("admission_closed", "ডিসচার্জ হয়ে যাওয়া রোগীর জন্য OT বুকিং করা যাবে না");

  const otRoom = data.otRoom || "OT-1";
  await assertNoRoomConflict(clinicId, { date: data.date, otRoom, startTime: data.startTime, endTime: data.endTime });

  let surgeonName = data.surgeonName || "";
  let surgeonId = data.surgeonId || null;
  if (data.surgeonId) {
    assertId(data.surgeonId, "সার্জন আইডি");
    const doc = await scoped(Doctor, clinicId).findById(data.surgeonId).lean();
    if (!doc) throw notFound("doctor_not_found", "সার্জন পাওয়া যায়নি");
    surgeonName = doc.name;
    surgeonId = doc._id;
  }

  const addCharge = data.addChargeToAdmission !== false && (data.chargeAmount || 0) > 0;
  const created = await scoped(OtBooking, clinicId).create({
    admissionId: adm._id,
    admissionNo: adm.admissionNo,
    patientId: adm.patientId,
    patient: adm.patient,
    date: data.date,
    startTime: data.startTime,
    endTime: data.endTime,
    otRoom,
    procedure: data.procedure,
    surgeonId,
    surgeonName,
    anaesthetistName: data.anaesthetistName || "",
    assistantName: data.assistantName || "",
    status: "scheduled",
    chargeAmount: data.chargeAmount || 0,
    chargeAddedToAdmission: addCharge,
    note: data.note || "",
    createdBy: ctx.user?.id || "",
    createdByName: ctx.user?.name || "",
  });

  if (addCharge) {
    await scoped(Admission, clinicId).updateOne(
      { _id: adm._id, status: "admitted" },
      {
        $push: {
          charges: {
            date: data.date,
            type: "ot",
            name: `OT চার্জ: ${data.procedure}`,
            amount: data.chargeAmount,
            qty: 1,
            refType: "ot",
            refId: String(created._id),
            by: ctx.user?.id || "",
            byName: ctx.user?.name || "",
            at: new Date(),
          },
        },
      }
    );
  }

  const out = serializeOtBooking(created);
  await writeAudit(ctx, {
    action: "ot.create",
    entity: "ot_booking",
    entityId: out.id,
    after: { admissionNo: out.admissionNo, date: out.date, otRoom: out.otRoom, procedure: out.procedure, chargeAmount: out.chargeAmount },
  });
  return out;
}

export async function updateOtBooking(ctx, id, data) {
  assertId(id, "OT বুকিং আইডি");
  const { clinicId } = ctx;
  const os = scoped(OtBooking, clinicId);
  const before = await os.findById(id).lean();
  if (!before) throw notFound("ot_not_found", "OT বুকিং পাওয়া যায়নি");

  const nextDate = data.date ?? before.date;
  const nextRoom = data.otRoom ?? before.otRoom;
  const nextStart = data.startTime ?? before.startTime;
  const nextEnd = data.endTime ?? before.endTime;
  if (nextEnd <= nextStart) throw badRequest("invalid_time", "শেষের সময় শুরুর সময়ের পরে হতে হবে");

  const nextStatus = data.status ?? before.status;
  if (nextStatus === "scheduled" || nextStatus === "in_progress") {
    await assertNoRoomConflict(clinicId, { date: nextDate, otRoom: nextRoom, startTime: nextStart, endTime: nextEnd, excludeId: id });
  }

  const $set = { ...data };
  delete $set.addChargeToAdmission;

  // আগে চার্জ যোগ না হয়ে থাকলে এখন যোগ করার অনুরোধ হলে
  const chargeAmt = data.chargeAmount ?? before.chargeAmount;
  if (data.addChargeToAdmission === true && !before.chargeAddedToAdmission && chargeAmt > 0 && nextStatus !== "cancelled") {
    const res = await scoped(Admission, clinicId).updateOne(
      { _id: before.admissionId, status: "admitted" },
      {
        $push: {
          charges: {
            date: nextDate,
            type: "ot",
            name: `OT চার্জ: ${data.procedure ?? before.procedure}`,
            amount: chargeAmt,
            qty: 1,
            refType: "ot",
            refId: String(before._id),
            by: ctx.user?.id || "",
            byName: ctx.user?.name || "",
            at: new Date(),
          },
        },
      }
    );
    if (res.modifiedCount === 1) $set.chargeAddedToAdmission = true;
  }

  const updated = await os.findOneAndUpdate({ _id: id }, { $set }, { new: true }).lean();
  const out = serializeOtBooking(updated);
  await writeAudit(ctx, {
    action: "ot.update",
    entity: "ot_booking",
    entityId: id,
    before: { status: before.status, date: before.date, startTime: before.startTime, otRoom: before.otRoom },
    after: { status: out.status, date: out.date, startTime: out.startTime, otRoom: out.otRoom },
  });
  return out;
}
