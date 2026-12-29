import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { smsSettingsSchema } from "@/lib/validators/sms.js";
import { loadPublicSmsSettings, saveSmsSettings } from "@/lib/sms/settings-service.js";

// secret (API key) কখনো ফেরত যায় না, শুধু hasSecret
export const GET = clinicRoute("sms.manage", async (_req, ctx) => {
  return json({ ok: true, settings: await loadPublicSmsSettings(ctx.clinicId) });
});

export const PATCH = clinicRoute("sms.manage", async (req, ctx) => {
  const body = smsSettingsSchema.parse(await req.json());
  return json({ ok: true, settings: await saveSmsSettings(ctx, body) });
});
