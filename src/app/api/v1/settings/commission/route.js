import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { requireModule } from "@/lib/tenant/guards.js";
import { commissionSettingsSchema } from "@/lib/validators/referral.js";
import { getCommissionSettings, saveCommissionSettings } from "@/lib/referral/service.js";

// settings.* এর মডিউল প্রিফিক্স নেই, তাই মডিউল বন্ধ হলে 403 এখানে নিজে দিতে হয়
export const GET = clinicRoute("settings.manage", async (_req, ctx) => {
  requireModule(ctx, "referral");
  return json({ ok: true, settings: await getCommissionSettings(ctx.clinicId) });
});

export const PATCH = clinicRoute("settings.manage", async (req, ctx) => {
  requireModule(ctx, "referral");
  const body = commissionSettingsSchema.parse(await req.json());
  return json({ ok: true, settings: await saveCommissionSettings(ctx, body) });
});
