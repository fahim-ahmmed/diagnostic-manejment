import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import TestPackage from "@/lib/models/TestPackage.js";
import { packageUpdateSchema } from "@/lib/validators/catalog.js";
import { serializePackage, assertTestsBelongToClinic } from "@/lib/catalog/packages.js";

export const GET = clinicRoute("tests.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(TestPackage, ctx.clinicId).findById(id).lean();
  if (!doc) throw notFound("package_not_found");
  return json({ ok: true, package: serializePackage(doc) });
});

export const PATCH = clinicRoute("tests.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const body = packageUpdateSchema.parse(await req.json());
  if (body.testIds) body.testIds = await assertTestsBelongToClinic(ctx.clinicId, body.testIds);
  const doc = await scoped(TestPackage, ctx.clinicId)
    .findOneAndUpdate({ _id: id }, { $set: body }, { new: true, runValidators: true })
    .lean();
  if (!doc) throw notFound("package_not_found");
  return json({ ok: true, package: serializePackage(doc) });
});
