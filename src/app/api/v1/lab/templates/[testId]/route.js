import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { writeAudit } from "@/lib/audit.js";
import Test from "@/lib/models/Test.js";
import TestTemplate from "@/lib/models/TestTemplate.js";
import { templateSchema } from "@/lib/validators/lab.js";

async function loadTest(ctx, testId) {
  assertObjectId(testId, "test_not_found");
  const test = await scoped(Test, ctx.clinicId).findById(testId).select("code name category").lean();
  if (!test) throw notFound("test_not_found", "টেস্ট পাওয়া যায়নি");
  return test;
}

export const GET = clinicRoute("lab.view", async (_req, ctx, { params }) => {
  const { testId } = await params;
  const test = await loadTest(ctx, testId);
  const tpl = await scoped(TestTemplate, ctx.clinicId).findOne({ testId }).lean();
  return json({
    ok: true,
    test: { id: String(test._id), code: test.code, name: test.name, category: test.category },
    template: tpl ? { parameters: tpl.parameters, note: tpl.note || "" } : null,
  });
});

// টেমপ্লেট বদল শুধু ভবিষ্যতের ফলাফলে প্রভাব ফেলে: আগের ফলাফলে নাম/একক/রেঞ্জ স্ন্যাপশট হিসেবে সংরক্ষিত
export const PUT = clinicRoute("lab.approve", async (req, ctx, { params }) => {
  const { testId } = await params;
  await loadTest(ctx, testId);
  const body = templateSchema.parse(await req.json());
  const before = await scoped(TestTemplate, ctx.clinicId).findOne({ testId }).lean();
  const doc = await scoped(TestTemplate, ctx.clinicId)
    .findOneAndUpdate({ testId }, { $set: { parameters: body.parameters, note: body.note } }, { new: true, upsert: true, runValidators: true })
    .lean();
  await writeAudit(ctx, {
    action: "lab.template.save",
    entity: "testTemplate",
    entityId: testId,
    before: before ? { parameters: before.parameters?.length } : null,
    after: { parameters: doc.parameters?.length },
  });
  return json({ ok: true, template: { parameters: doc.parameters, note: doc.note || "" } });
});
