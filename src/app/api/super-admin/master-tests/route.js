import { json } from "@/lib/api.js";
import { conflict } from "@/lib/errors.js";
import { isDuplicateKey } from "@/lib/db/errors.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import MasterTest from "@/lib/models/MasterTest.js";
import { masterTestSchema } from "@/lib/validators/catalog.js";

export const GET = superAdminRoute(async () => {
  const docs = await MasterTest.find().sort({ category: 1, name: 1 }).lean();
  return json({ ok: true, masterTests: docs.map(serializeDoc) });
});

export const POST = superAdminRoute(async (req) => {
  const body = masterTestSchema.parse(await req.json());
  try {
    const doc = await MasterTest.create(body);
    return json({ ok: true, masterTest: serializeDoc(doc.toObject()) }, 201);
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("code_exists", `কোড ${body.code} আগেই আছে`);
    throw err;
  }
});
