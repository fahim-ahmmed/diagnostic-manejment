import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Doctor from "@/lib/models/Doctor.js";
import { doctorSchema } from "@/lib/validators/catalog.js";

export const GET = clinicRoute("doctors.view", async (req, ctx) => {
  const onlyActive = new URL(req.url).searchParams.get("active") === "1";
  const filter = onlyActive ? { active: true } : {};
  // তালিকায় ছবি পাঠানো হয় না (ভারী); ছবি পাওয়া যায় GET /doctors/[id] এ
  const docs = await scoped(Doctor, ctx.clinicId).find(filter).select("-photo").sort({ sortOrder: 1, name: 1 }).lean();
  return json({ ok: true, doctors: docs.map(serializeDoc) });
});

export const POST = clinicRoute("doctors.manage", async (req, ctx) => {
  const body = doctorSchema.parse(await req.json());
  const doc = await scoped(Doctor, ctx.clinicId).create({ ...body, createdBy: ctx.user.id });
  return json({ ok: true, doctor: serializeDoc(doc.toObject()) }, 201);
});
