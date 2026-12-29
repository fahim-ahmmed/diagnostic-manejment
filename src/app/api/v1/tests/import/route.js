import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import { csvImportSchema } from "@/lib/validators/catalog.js";
import { parseTestsCsv } from "@/lib/catalog/tests-csv.js";

const CHUNK = 25;

// code অনুযায়ী upsert: থাকলে আপডেট (বাল্ক দাম আপডেটও এভাবে), না থাকলে নতুন
export const POST = clinicRoute("tests.manage", async (req, ctx) => {
  const { csv } = csvImportSchema.parse(await req.json());
  const { rows, errors, total } = parseTestsCsv(csv);
  if (!rows.length) {
    throw badRequest("nothing_to_import", errors[0]?.message || "ইমপোর্ট করার মতো বৈধ সারি নেই");
  }

  const t = scoped(Test, ctx.clinicId);
  let created = 0;
  let updated = 0;

  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    await Promise.all(
      chunk.map(async (r) => {
        const { code, ...fields } = r;
        const res = await t.updateOne({ code }, { $set: fields }, { upsert: true });
        if (res.upsertedCount) created++;
        else updated++;
      })
    );
  }

  return json({ ok: true, total, created, updated, skipped: errors.length, errors: errors.slice(0, 50) });
});
