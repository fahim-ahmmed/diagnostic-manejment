import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import { BD_DEFAULT_TESTS } from "@/lib/catalog/bd-default-tests.js";

export const POST = clinicRoute("tests.manage", async (_req, ctx) => {
  const t = scoped(Test, ctx.clinicId);
  const existing = await t.find({}).select("code").lean();
  const have = new Set(existing.map((x) => String(x.code || "").toUpperCase()));

  const toInsert = BD_DEFAULT_TESTS.filter((x) => !have.has(x.code.toUpperCase())).map((x) => ({
    clinicId: ctx.clinicId,
    code: x.code.toUpperCase(),
    name: x.name,
    category: x.category,
    price: x.price,
    sampleType: x.sampleType || "",
    preparation: x.preparation || "",
    reportTime: x.reportTime || "",
    active: true,
    createdBy: ctx.user.id,
  }));

  if (toInsert.length > 0) {
    await Test.insertMany(toInsert, { ordered: false }).catch(() => {});
  }

  return json({
    ok: true,
    added: toInsert.length,
    totalCatalog: BD_DEFAULT_TESTS.length,
  });
});
