import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import MasterTest from "@/lib/models/MasterTest.js";
import { importMasterSchema } from "@/lib/validators/catalog.js";

const CHUNK = 25;

// মাস্টার থেকে কপি: নতুন টেস্ট নিষ্ক্রিয় অবস্থায় আসে (দাম বসিয়ে চালু করতে হয়); আগে থেকে থাকা টেস্ট অপরিবর্তিত
export const POST = clinicRoute("tests.manage", async (req, ctx) => {
  const body = importMasterSchema.parse(await req.json());
  if (!body.all && !body.ids?.length && !body.category) {
    throw badRequest("nothing_selected", "কোন টেস্ট কপি করবেন তা বাছুন");
  }

  const filter = {};
  if (!body.all) {
    if (body.ids?.length) filter._id = { $in: body.ids };
    if (body.category) filter.category = body.category;
  }
  const masters = await MasterTest.find(filter).lean();

  const t = scoped(Test, ctx.clinicId);
  let created = 0;
  let skipped = 0;
  for (let i = 0; i < masters.length; i += CHUNK) {
    await Promise.all(
      masters.slice(i, i + CHUNK).map(async (m) => {
        const res = await t.updateOne(
          { code: m.code },
          {
            $setOnInsert: {
              name: m.name,
              category: m.category,
              price: m.suggestedPrice || 0,
              sampleType: m.sampleType,
              preparation: m.preparation,
              reportTime: m.reportTime,
              active: false,
              masterId: m._id,
            },
          },
          { upsert: true }
        );
        if (res.upsertedCount) created++;
        else skipped++;
      })
    );
  }
  return json({ ok: true, matched: masters.length, created, skipped });
});
