import { json } from "@/lib/api.js";
import { billingGuardedRoute } from "@/lib/billing/route.js";
import { billingSettingsSchema } from "@/lib/validators/billing.js";
import { saveModuleSettings } from "@/lib/settings/module-settings.js";
import { getBillingSettings } from "@/lib/billing/settings.js";

export const GET = billingGuardedRoute("settings.manage", async (_req, ctx) => {
  return json({ ok: true, settings: await getBillingSettings(ctx.clinicId) });
});

export const PATCH = billingGuardedRoute("settings.manage", async (req, ctx) => {
  const body = billingSettingsSchema.parse(await req.json());
  await saveModuleSettings(ctx, "billing", body);
  return json({ ok: true, settings: await getBillingSettings(ctx.clinicId) });
});
