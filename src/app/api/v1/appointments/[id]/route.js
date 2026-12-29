import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Appointment from "@/lib/models/Appointment.js";
import { appointmentStatusSchema } from "@/lib/validators/patients.js";
import { changeAppointmentStatus } from "@/lib/opd/service.js";

export const GET = clinicRoute("opd.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(Appointment, ctx.clinicId).findById(id).lean();
  if (!doc) throw notFound("appointment_not_found", "সিরিয়াল পাওয়া যায়নি");
  return json({ ok: true, appointment: { ...serializeDoc(doc), doctorId: String(doc.doctorId), patientId: String(doc.patientId) } });
});

export const PATCH = clinicRoute("opd.update", async (req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const body = appointmentStatusSchema.parse(await req.json());
  const appointment = await changeAppointmentStatus(ctx, id, body.status, body.cancelReason);
  return json({ ok: true, appointment });
});
