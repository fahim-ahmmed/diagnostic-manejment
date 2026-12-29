import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Patient from "@/lib/models/Patient.js";
import { patientUpdateSchema } from "@/lib/validators/patients.js";

export const GET = clinicRoute("patients.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(Patient, ctx.clinicId).findById(id).lean();
  if (!doc) throw notFound("patient_not_found", "রোগী পাওয়া যায়নি");
  return json({ ok: true, patient: serializeDoc(doc) });
});

// রোগী নম্বর বদলানো যায় না; পুরনো সিরিয়ালের নামের স্ন্যাপশটও বদলায় না
export const PATCH = clinicRoute("patients.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const body = patientUpdateSchema.parse(await req.json());
  const doc = await scoped(Patient, ctx.clinicId)
    .findOneAndUpdate({ _id: id }, { $set: body }, { new: true, runValidators: true })
    .lean();
  if (!doc) throw notFound("patient_not_found", "রোগী পাওয়া যায়নি");
  return json({ ok: true, patient: serializeDoc(doc) });
});
