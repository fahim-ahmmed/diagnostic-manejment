import { badRequest, conflict, notFound } from "../errors.js";
import { scoped } from "../db/scoped.js";
import { allocateWithLimit, readSequences } from "../db/counter.js";
import { emit } from "../events/index.js";
import Doctor from "../models/Doctor.js";
import Patient from "../models/Patient.js";
import Appointment from "../models/Appointment.js";
import { createPatient } from "../patients/service.js";
import { serialKey } from "../patients/number.js";
import { ACTIVE_STATUSES, canTransition } from "./status.js";
import { checkBookableDate } from "./dates.js";
import { resolveSlot } from "./booking.js";
import { doctorSlotsForDate } from "../catalog/schedule.js";
import { serializeDoc } from "../serialize.js";

const eventCtx = (ctx) => ({ clinicId: ctx.clinicId, clinic: ctx.clinic, user: ctx.user });

function plain(doc) {
  const o = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return { ...serializeDoc(o), doctorId: String(o.doctorId), patientId: String(o.patientId) };
}

/**
 * কাউন্টার থেকে সিরিয়াল বুক করা। ctx = requireClinicContext() ফলাফল।
 * input: { patientId | newPatient, doctorId, date, slotStart?, notes? }
 */
export async function bookAppointment(ctx, input) {
  const { clinicId, user } = ctx;

  const doctor = await scoped(Doctor, clinicId).findById(input.doctorId).lean();
  if (!doctor || !doctor.active) throw notFound("doctor_not_found", "ডাক্তার পাওয়া যায়নি বা নিষ্ক্রিয়");

  const dateCheck = checkBookableDate(input.date);
  if (!dateCheck.ok) throw badRequest(dateCheck.code, dateCheck.message);

  const slotRes = resolveSlot(doctor, input.date, input.slotStart);
  if (!slotRes.ok) throw badRequest(slotRes.code, slotRes.message);
  const slot = slotRes.slot;

  let patient = null;
  if (input.patientId) {
    patient = await scoped(Patient, clinicId).findById(input.patientId).lean();
    if (!patient) throw notFound("patient_not_found", "রোগী পাওয়া যায়নি");
    const dup = await scoped(Appointment, clinicId)
      .findOne({ patientId: patient._id, doctorId: doctor._id, date: input.date, status: { $in: ACTIVE_STATUSES } })
      .lean();
    if (dup) {
      throw conflict("duplicate_booking", `এই রোগীর এই ডাক্তারের এই তারিখে সিরিয়াল আগেই আছে (সিরিয়াল ${dup.serialNo})`);
    }
  }

  const key = serialKey(String(doctor._id), input.date, slot.start);
  const issued = (await readSequences(clinicId, [key])).get(key) ?? 0;
  if (issued >= slot.maxSerial) throw conflict("slot_full", "এই সময়ের সব সিরিয়াল শেষ হয়ে গেছে");

  // সিরিয়াল পাওয়া নিশ্চিত হওয়ার আগে নতুন রোগী তৈরি করি না (শূন্য ঝুলন্ত রোগী এড়াতে প্রি-চেক ওপরে)
  if (!patient) {
    const created = await createPatient(
      { clinicId, prefix: ctx.clinic.settings?.patientPrefix || "P", userId: user.id },
      input.newPatient
    );
    patient = created.toObject();
  }

  const serialNo = await allocateWithLimit(clinicId, key, slot.maxSerial);
  if (serialNo === null) throw conflict("slot_full", "এই সময়ের সব সিরিয়াল শেষ হয়ে গেছে");

  const appt = await scoped(Appointment, clinicId).create({
    doctorId: doctor._id,
    patientId: patient._id,
    date: input.date,
    slotStart: slot.start,
    slotEnd: slot.end,
    serialNo,
    status: "booked",
    fee: doctor.visitFee || 0,
    patientName: patient.name,
    patientNo: patient.patientNo,
    patientPhone: patient.phone || "",
    doctorName: doctor.name,
    notes: input.notes || "",
    source: "counter",
    statusLog: [{ status: "booked", at: new Date(), by: user.id }],
    createdBy: user.id,
  });

  const result = plain(appt);
  await emit("appointment.created", { ctx: eventCtx(ctx), appointment: result });
  return result;
}

/** স্ট্যাটাস বদল (উপস্থিত/দেখা হয়েছে/বাতিল/আসেনি); অবৈধ ধাপ হলে 409 */
export async function changeAppointmentStatus(ctx, id, to, cancelReason = "") {
  const appts = scoped(Appointment, ctx.clinicId);
  const current = await appts.findById(id).lean();
  if (!current) throw notFound("appointment_not_found", "সিরিয়াল পাওয়া যায়নি");

  if (!canTransition(current.status, to)) {
    throw conflict("bad_transition", `"${current.status}" থেকে "${to}" করা যায় না`);
  }
  if (to === "cancelled" && !cancelReason?.trim()) {
    throw badRequest("reason_required", "বাতিলের কারণ লিখুন");
  }

  const updated = await appts
    .findOneAndUpdate(
      { _id: id, status: current.status }, // ততক্ষণে অন্য কেউ বদলে ফেললে মিলবে না
      {
        $set: { status: to, ...(to === "cancelled" ? { cancelReason: cancelReason.trim() } : {}) },
        $push: { statusLog: { status: to, at: new Date(), by: ctx.user.id } },
      },
      { new: true }
    )
    .lean();
  if (!updated) throw conflict("status_changed", "অন্য কেউ এই সিরিয়ালের অবস্থা বদলে দিয়েছে, পাতা রিফ্রেশ করুন");

  const result = plain(updated);
  await emit("appointment.status_changed", { ctx: eventCtx(ctx), appointment: result, from: current.status, to });
  return result;
}

/** নির্দিষ্ট ডাক্তার ও তারিখে স্লট এবং কতগুলো সিরিয়াল দেওয়া হয়েছে */
export async function getAvailability(ctx, doctorId, date) {
  const doctor = await scoped(Doctor, ctx.clinicId).findById(doctorId).select("-photo").lean();
  if (!doctor) throw notFound("doctor_not_found", "ডাক্তার পাওয়া যায়নি");

  const dateCheck = checkBookableDate(date);
  const slots = doctorSlotsForDate(doctor, date);
  const keys = slots.map((s) => serialKey(String(doctor._id), date, s.start));
  const issued = await readSequences(ctx.clinicId, keys);

  return {
    doctor: { id: String(doctor._id), name: doctor.name, visitFee: doctor.visitFee || 0, active: doctor.active },
    bookable: dateCheck.ok,
    message: dateCheck.ok ? "" : dateCheck.message,
    slots: slots.map((s, i) => {
      const booked = issued.get(keys[i]) ?? 0;
      return { start: s.start, end: s.end, maxSerial: s.maxSerial, issued: booked, remaining: Math.max(0, s.maxSerial - booked) };
    }),
  };
}
