import mongoose from "mongoose";
import { apiRoute, json } from "@/lib/api.js";
import { conflict, notFound } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { requireSuperAdmin } from "@/lib/tenant/guards.js";
import { serializeClinic, invalidateClinicCache } from "@/lib/tenant/resolve.js";
import { updateClinicSchema } from "@/lib/validators/clinic.js";
import { limitsForPlan } from "@/lib/config/plans.config.js";
import { assertCustomDomainAllowed, validatedModules } from "@/lib/clinics.js";

async function loadClinic(params) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) throw notFound("clinic_not_found");
  await connectDB();
  const clinic = await Clinic.findById(id);
  if (!clinic) throw notFound("clinic_not_found");
  return clinic;
}

export const GET = apiRoute(async (_req, { params }) => {
  await requireSuperAdmin();
  const clinic = await loadClinic(params);
  return json({ ok: true, clinic: serializeClinic(clinic.toObject()) });
});

export const PATCH = apiRoute(async (req, { params }) => {
  await requireSuperAdmin();
  const body = updateClinicSchema.parse(await req.json());
  const clinic = await loadClinic(params);

  if (body.name !== undefined) clinic.name = body.name;
  if (body.status !== undefined) clinic.status = body.status;
  if (body.contact !== undefined) {
    clinic.contact = { ...(clinic.contact?.toObject?.() || clinic.contact || {}), ...body.contact };
  }
  if (body.theme !== undefined) {
    clinic.theme = { ...(clinic.theme?.toObject?.() || clinic.theme || {}), ...body.theme };
  }
  if (body.settings !== undefined) {
    clinic.settings = { ...(clinic.settings?.toObject?.() || clinic.settings || {}), ...body.settings };
  }

  if (body.plan !== undefined && body.plan !== clinic.plan) {
    clinic.plan = body.plan;
    const nextLimits = limitsForPlan(body.plan);
    const currentSmsCredits = clinic.limits?.smsCredits ?? 0;
    clinic.limits = { ...nextLimits, smsCredits: Math.max(currentSmsCredits, nextLimits.smsCredits ?? 0) };
  }
  if (body.maxStaff !== undefined) {
    clinic.limits = { ...(clinic.limits?.toObject?.() || clinic.limits || {}), maxStaff: body.maxStaff };
  }
  if (body.modules !== undefined) clinic.modules = validatedModules(body.modules);

  if (body.customDomain !== undefined) {
    const domain = body.customDomain || undefined;
    assertCustomDomainAllowed(domain);
    if (domain && (await Clinic.exists({ customDomain: domain, _id: { $ne: clinic._id } }))) {
      throw conflict("domain_exists", "এই ডোমেইন আগেই যুক্ত আছে");
    }
    clinic.customDomain = domain;
  }

  if (body.expiresAt !== undefined) clinic.subscription.expiresAt = body.expiresAt ? new Date(body.expiresAt) : undefined;
  if (body.graceDays !== undefined) clinic.subscription.graceDays = body.graceDays;

  await clinic.save();
  invalidateClinicCache();
  return json({ ok: true, clinic: serializeClinic(clinic.toObject()) });
});
