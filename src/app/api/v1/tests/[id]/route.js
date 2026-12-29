import { json } from "@/lib/api.js";
import { forbidden, notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Test from "@/lib/models/Test.js";
import { testUpdateSchema } from "@/lib/validators/catalog.js";

export const GET = clinicRoute("tests.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(Test, ctx.clinicId).findById(id).lean();
  if (!doc) throw notFound("test_not_found");
  return json({ ok: true, test: serializeDoc(doc) });
});

export const PATCH = clinicRoute("tests.manage", async (req, ctx, { params }) => {
  if (ctx.role !== "clinic_admin") throw forbidden("শুধুমাত্র ম্যানেজার টেস্ট পরিবর্তন করতে পারবেন");
  const { id } = await params;
  assertObjectId(id);
  const body = testUpdateSchema.parse(await req.json());
  const doc = await scoped(Test, ctx.clinicId)
    .findOneAndUpdate({ _id: id }, { $set: body }, { new: true, runValidators: true })
    .lean();
  if (!doc) throw notFound("test_not_found");
  return json({ ok: true, test: serializeDoc(doc) });
});

export const DELETE = clinicRoute("tests.manage", async (_req, ctx, { params }) => {
  if (ctx.role !== "clinic_admin") throw forbidden("শুধুমাত্র ম্যানেজার টেস্ট মুছতে পারবেন");
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(Test, ctx.clinicId).findOneAndDelete({ _id: id }).lean();
  if (!doc) throw notFound("test_not_found");
  return json({ ok: true, deletedId: id });
});
