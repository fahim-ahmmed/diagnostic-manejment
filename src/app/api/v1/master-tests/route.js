import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import MasterTest from "@/lib/models/MasterTest.js";

// ক্লিনিকের পক্ষ থেকে মাস্টার তালিকা শুধু পড়ার জন্য
export const GET = clinicRoute("tests.manage", async () => {
  const docs = await MasterTest.find().sort({ category: 1, name: 1 }).lean();
  return json({ ok: true, masterTests: docs.map(serializeDoc) });
});
