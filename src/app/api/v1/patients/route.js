import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import Patient from "@/lib/models/Patient.js";
import { patientSchema } from "@/lib/validators/patients.js";
import { createPatient } from "@/lib/patients/service.js";
import { fromBnDigits } from "@/lib/money.js";

export const GET = clinicRoute("patients.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const q = fromBnDigits((sp.get("q") || "").trim());
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 20));

  const filter = {};
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: re }, { phone: re }, { patientNo: re }];
  }

  const p = scoped(Patient, ctx.clinicId);
  const [docs, total] = await Promise.all([
    p.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    p.countDocuments(filter),
  ]);
  return json({ ok: true, patients: docs.map(serializeDoc), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const POST = clinicRoute("patients.manage", async (req, ctx) => {
  const body = patientSchema.parse(await req.json());
  const doc = await createPatient(
    { clinicId: ctx.clinicId, prefix: ctx.clinic.settings?.patientPrefix || "P", userId: ctx.user.id },
    body
  );
  return json({ ok: true, patient: serializeDoc(doc.toObject()) }, 201);
});
