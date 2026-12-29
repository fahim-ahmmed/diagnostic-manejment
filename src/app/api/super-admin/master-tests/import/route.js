import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import MasterTest from "@/lib/models/MasterTest.js";
import { csvImportSchema } from "@/lib/validators/catalog.js";
import { parseTestsCsv } from "@/lib/catalog/tests-csv.js";

const CHUNK = 25;

export const POST = superAdminRoute(async (req) => {
  const { csv } = csvImportSchema.parse(await req.json());
  const { rows, errors, total } = parseTestsCsv(csv);
  if (!rows.length) throw badRequest("nothing_to_import", errors[0]?.message || "ইমপোর্ট করার মতো বৈধ সারি নেই");

  let created = 0;
  let updated = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await Promise.all(
      rows.slice(i, i + CHUNK).map(async (r) => {
        const { code, price, active: _active, ...rest } = r; // মাস্টারে active নেই; দাম = suggestedPrice
        const res = await MasterTest.updateOne({ code }, { $set: { ...rest, suggestedPrice: price } }, { upsert: true });
        if (res.upsertedCount) created++;
        else updated++;
      })
    );
  }
  return json({ ok: true, total, created, updated, skipped: errors.length, errors: errors.slice(0, 50) });
});
