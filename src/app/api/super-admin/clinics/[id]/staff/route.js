import mongoose from "mongoose";
import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import Clinic from "@/lib/models/Clinic.js";
import { serializeClinic } from "@/lib/tenant/resolve.js";
import { getStaffService } from "@/lib/staff/index.js";
import { createStaffSchema } from "@/lib/validators/staff.js";
import { writeAudit } from "@/lib/audit.js";

export const GET = superAdminRoute(async (_req, _ctx, { params }) => {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) throw notFound("clinic_not_found");
  const doc = await Clinic.findById(id).lean();
  if (!doc) throw notFound("clinic_not_found");
  const clinic = serializeClinic(doc);
  const staff = await getStaffService();
  return json({
    ok: true,
    staff: await staff.list(clinic.id),
    activeCount: await staff.countActive(clinic.id),
    maxStaff: clinic.limits?.maxStaff ?? null,
  });
});

export const POST = superAdminRoute(async (req, ctx, { params }) => {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) throw notFound("clinic_not_found");
  const doc = await Clinic.findById(id).lean();
  if (!doc) throw notFound("clinic_not_found");
  const clinic = serializeClinic(doc);

  const input = createStaffSchema.parse(await req.json());
  const staff = await getStaffService();
  const created = await staff.create({ clinic, input });
  await writeAudit(
    { clinicId: clinic.id, user: ctx.user, role: "super_admin" },
    {
      action: "staff.create",
      entity: "user",
      entityId: created.id,
      after: { name: created.name, email: created.email, role: created.role },
      note: "Super Admin থেকে তৈরি",
    }
  );
  return json({ ok: true, staff: created }, 201);
});
