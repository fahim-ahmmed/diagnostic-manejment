import mongoose from "mongoose";
import { apiRoute, json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import { requireSuperAdmin } from "@/lib/tenant/guards.js";
import Clinic from "@/lib/models/Clinic.js";
import ClinicNotice from "@/lib/models/ClinicNotice.js";

export const GET = apiRoute(async () => {
  await requireSuperAdmin();
  await connectDB();
  const docs = await ClinicNotice.find().sort({ createdAt: -1 }).limit(50).lean();
  return json({ ok: true, notices: JSON.parse(JSON.stringify(docs)) });
});

export const POST = apiRoute(async (req) => {
  const ctx = await requireSuperAdmin();
  const body = await req.json();
  const message = String(body.message || "").trim();
  if (message.length < 3) throw badRequest("invalid_message", "নোটিশের বার্তা লিখুন");

  const targetType = body.targetType === "clinic" ? "clinic" : "all";
  const severity = ["info", "warning", "urgent"].includes(body.severity) ? body.severity : "warning";
  const title = String(body.title || "জরুরি নোটিশ").trim();

  await connectDB();
  let clinicId = null;
  let clinicName = "সব ক্লিনিক";

  if (targetType === "clinic") {
    if (!body.clinicId || !mongoose.isValidObjectId(body.clinicId)) {
      throw badRequest("invalid_clinic", "একটি নির্দিষ্ট ক্লিনিক সিলেক্ট করুন");
    }
    const c = await Clinic.findById(body.clinicId).select("name").lean();
    if (!c) throw badRequest("clinic_not_found", "ক্লিনিক পাওয়া যায়নি");
    clinicId = c._id;
    clinicName = c.name;
  }

  const doc = await ClinicNotice.create({
    targetType,
    clinicId,
    clinicName,
    title,
    message,
    severity,
    active: true,
    createdBy: ctx.user.name || "Super Admin",
  });

  return json({ ok: true, notice: JSON.parse(JSON.stringify(doc)) }, 201);
});

export const DELETE = apiRoute(async (req) => {
  await requireSuperAdmin();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id || !mongoose.isValidObjectId(id)) throw badRequest("invalid_id", "সঠিক আইডি দিন");
  await connectDB();
  await ClinicNotice.deleteOne({ _id: id });
  return json({ ok: true });
});
