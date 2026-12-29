import { json } from "@/lib/api.js";
import { conflict } from "@/lib/errors.js";
import { isDuplicateKey } from "@/lib/db/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import Test from "@/lib/models/Test.js";
import { testSchema } from "@/lib/validators/catalog.js";

export const GET = clinicRoute("tests.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") || "").trim();
  const category = sp.get("category") || "";
  const active = sp.get("active");
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));

  const filter = {};
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: re }, { code: re }];
  }
  if (category) filter.category = category;
  if (active === "1") filter.active = true;
  if (active === "0") filter.active = false;

  const t = scoped(Test, ctx.clinicId);
  const [docs, total, categories] = await Promise.all([
    t.find(filter).sort({ category: 1, name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    t.countDocuments(filter),
    t.distinct("category"),
  ]);

  return json({
    ok: true,
    tests: docs.map(serializeDoc),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    categories: categories.sort(),
  });
});

export const POST = clinicRoute("tests.manage", async (req, ctx) => {
  const body = testSchema.parse(await req.json());
  try {
    const doc = await scoped(Test, ctx.clinicId).create({ ...body, createdBy: ctx.user.id });
    return json({ ok: true, test: serializeDoc(doc.toObject()) }, 201);
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("code_exists", `কোড ${body.code} আগেই ব্যবহার হয়েছে`);
    throw err;
  }
});
