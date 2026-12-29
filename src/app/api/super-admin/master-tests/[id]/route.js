import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import MasterTest from "@/lib/models/MasterTest.js";
import { masterTestUpdateSchema } from "@/lib/validators/catalog.js";

export const PATCH = superAdminRoute(async (req, _ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const body = masterTestUpdateSchema.parse(await req.json());
  const doc = await MasterTest.findByIdAndUpdate(id, { $set: body }, { new: true, runValidators: true }).lean();
  if (!doc) throw notFound("master_not_found");
  return json({ ok: true, masterTest: serializeDoc(doc) });
});

// মাস্টার মুছলে ক্লিনিকে কপি হয়ে যাওয়া টেস্ট অপরিবর্তিত থাকে
export const DELETE = superAdminRoute(async (_req, _ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const res = await MasterTest.deleteOne({ _id: id });
  if (!res.deletedCount) throw notFound("master_not_found");
  return json({ ok: true });
});
