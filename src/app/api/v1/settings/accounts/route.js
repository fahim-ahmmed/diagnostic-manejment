import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { accountsSettingsSchema } from "@/lib/validators/accounts.js";
import { getAccountsSettings, saveAccountsSettings } from "@/lib/accounts/service.js";

// খরচের ক্যাটাগরি (moduleSettings.accounts.expenseCategories)
export const GET = clinicRoute("accounts.view", async (_req, ctx) => json({ ok: true, settings: await getAccountsSettings(ctx.clinicId) }));

export const PATCH = clinicRoute("accounts.manage", async (req, ctx) => {
  const body = accountsSettingsSchema.parse(await req.json());
  return json({ ok: true, settings: await saveAccountsSettings(ctx, body) });
});
