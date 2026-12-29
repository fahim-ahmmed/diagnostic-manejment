import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Appointment from "@/lib/models/Appointment.js";
import { appointmentCreateSchema } from "@/lib/validators/patients.js";
import { bookAppointment } from "@/lib/opd/service.js";
import { todayDhaka } from "@/lib/opd/dates.js";
import { isValidDateString } from "@/lib/catalog/schedule.js";
import { APPOINTMENT_STATUSES } from "@/lib/opd/status.js";

function view(doc) {
  return { ...serializeDoc(doc), doctorId: String(doc.doctorId), patientId: String(doc.patientId) };
}

export const GET = clinicRoute("opd.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const patientId = sp.get("patientId");
  const appts = scoped(Appointment, ctx.clinicId);

  // রোগীর ইতিহাস
  if (patientId) {
    assertObjectId(patientId);
    const docs = await appts.find({ patientId }).sort({ date: -1, serialNo: -1 }).limit(50).lean();
    return json({ ok: true, appointments: docs.map(view) });
  }

  const date = sp.get("date") || todayDhaka();
  if (!isValidDateString(date)) throw badRequest("invalid_date", "তারিখ ঠিক নয়");
  const filter = { date };
  const doctorId = sp.get("doctorId");
  if (doctorId) {
    assertObjectId(doctorId);
    filter.doctorId = doctorId;
  }
  const status = sp.get("status");
  if (status) {
    if (!APPOINTMENT_STATUSES.includes(status)) throw badRequest("invalid_status", "স্ট্যাটাস ঠিক নয়");
    filter.status = status;
  }
  const docs = await appts.find(filter).sort({ doctorName: 1, slotStart: 1, serialNo: 1 }).lean();
  return json({ ok: true, date, appointments: docs.map(view) });
});

export const POST = clinicRoute("opd.book", async (req, ctx) => {
  const body = appointmentCreateSchema.parse(await req.json());
  const appointment = await bookAppointment(ctx, body);
  return json({ ok: true, appointment }, 201);
});
