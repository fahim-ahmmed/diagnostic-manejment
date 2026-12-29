// কাউন্টারের আইটেম খোঁজা: শুধু সক্রিয় টেস্ট ও প্যাকেজ। billing.create লাগে (tests মডিউল বন্ধ থাকলেও বিলিং চলে)
import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import Test from "@/lib/models/Test.js";
import TestPackage from "@/lib/models/TestPackage.js";

export const GET = clinicRoute("billing.create", async (req, ctx) => {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (q.length < 1) return json({ ok: true, tests: [], packages: [] });
  const re = new RegExp(escapeRegex(q), "i");
  const [tests, packages] = await Promise.all([
    scoped(Test, ctx.clinicId).find({ active: true, $or: [{ name: re }, { code: re }] }).sort({ name: 1 }).limit(15).lean(),
    scoped(TestPackage, ctx.clinicId).find({ active: true, name: re }).sort({ name: 1 }).limit(10).lean(),
  ]);
  return json({
    ok: true,
    tests: tests.map((t) => ({ id: String(t._id), code: t.code, name: t.name, category: t.category, price: t.price })),
    packages: packages.map((p) => ({ id: String(p._id), name: p.name, price: p.price, testCount: (p.testIds || []).length })),
  });
});
