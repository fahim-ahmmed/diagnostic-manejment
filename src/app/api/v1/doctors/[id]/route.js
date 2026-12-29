import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Doctor from "@/lib/models/Doctor.js";
import { doctorUpdateSchema } from "@/lib/validators/catalog.js";

export const GET = clinicRoute("doctors.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(Doctor, ctx.clinicId).findById(id).lean();
  if (!doc) throw notFound("doctor_not_found");
  return json({ ok: true, doctor: serializeDoc(doc) });
});

export const PATCH = clinicRoute("doctors.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const body = doctorUpdateSchema.parse(await req.json());
  const doc = await scoped(Doctor, ctx.clinicId)
    .findOneAndUpdate({ _id: id }, { $set: body }, { new: true, runValidators: true })
    .lean();
  if (!doc) throw notFound("doctor_not_found");
  return json({ ok: true, doctor: serializeDoc(doc) });
});
