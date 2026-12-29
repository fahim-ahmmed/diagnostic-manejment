import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializePackage, assertTestsBelongToClinic } from "@/lib/catalog/packages.js";
import TestPackage from "@/lib/models/TestPackage.js";
import { packageSchema } from "@/lib/validators/catalog.js";

export const GET = clinicRoute("tests.view", async (_req, ctx) => {
  const docs = await scoped(TestPackage, ctx.clinicId).find().sort({ name: 1 }).lean();
  return json({ ok: true, packages: docs.map(serializePackage) });
});

export const POST = clinicRoute("tests.manage", async (req, ctx) => {
  const body = packageSchema.parse(await req.json());
  const testIds = await assertTestsBelongToClinic(ctx.clinicId, body.testIds);
  const doc = await scoped(TestPackage, ctx.clinicId).create({ ...body, testIds, createdBy: ctx.user.id });
  return json({ ok: true, package: serializePackage(doc.toObject()) }, 201);
});
