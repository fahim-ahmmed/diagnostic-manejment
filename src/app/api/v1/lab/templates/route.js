import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import TestTemplate from "@/lib/models/TestTemplate.js";

// সব সক্রিয় টেস্ট + টেমপ্লেট আছে কিনা
export const GET = clinicRoute("lab.view", async (_req, ctx) => {
  const [tests, templates] = await Promise.all([
    scoped(Test, ctx.clinicId).find({ active: true }).select("code name category").sort({ category: 1, name: 1 }).lean(),
    scoped(TestTemplate, ctx.clinicId).find().select("testId parameters").lean(),
  ]);
  const counts = new Map(templates.map((t) => [String(t.testId), t.parameters?.length ?? 0]));
  return json({
    ok: true,
    tests: tests.map((t) => ({ id: String(t._id), code: t.code, name: t.name, category: t.category, parameterCount: counts.get(String(t._id)) ?? 0 })),
  });
});
