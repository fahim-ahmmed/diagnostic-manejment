import { json, apiRoute } from "@/lib/api.js";
import { forbidden } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { hasPermission } from "@/lib/permissions.js";
import { requireClinicContext, requireModule, requirePermission } from "@/lib/tenant/guards.js";
import { serializeDoc } from "@/lib/serialize.js";
import { referrerSchema } from "@/lib/validators/referral.js";
import { createReferrer, listReferrers, referrerPickList } from "@/lib/referral/service.js";

// চুক্তি 5.3: GET /api/v1/referrers?active=1 → { ok, referrers:[{ id, name, type }] }
// ফেজ ৪ এর পিকার রিসেপশনিস্ট/ক্যাশিয়ারও ব্যবহার করে (তাদের referral.view নেই), তাই ?active=1 তালিকা
// billing.create থাকলেও চলে (শুধু id/name/type, কমিশনের রুল নয়)। মডিউল বন্ধ হলে 403 → পিকার লুকাবে।
export const GET = apiRoute(async (req) => {
  const ctx = await requireClinicContext();
  requireModule(ctx, "referral");
  const sp = new URL(req.url).searchParams;
  const activeOnly = sp.get("active") === "1";

  if (activeOnly) {
    if (!hasPermission(ctx.role, "referral.view") && !hasPermission(ctx.role, "billing.create")) {
      throw forbidden("permission_denied", "অনুমতি নেই: referral.view");
    }
    await connectDB();
    return json({ ok: true, referrers: await referrerPickList(ctx.clinicId) });
  }

  requirePermission(ctx, "referral.view");
  await connectDB();
  const type = ["doctor", "agent", "pro"].includes(sp.get("type")) ? sp.get("type") : undefined;
  const list = await listReferrers(ctx.clinicId, { type, q: (sp.get("q") || "").trim() || undefined });
  return json({ ok: true, referrers: list.map(serializeDoc) });
});


export const POST = clinicRoute("referral.manage", async (req, ctx) => {
  const body = referrerSchema.parse(await req.json());
  const doc = await createReferrer(ctx, body);
  return json({ ok: true, referrer: serializeDoc(doc) }, 201);
});
