import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { requireModule } from "@/lib/tenant/guards.js";
import { getLabSettings, saveLabSettings } from "@/lib/lab/settings.js";
import { labSettingsSchema } from "@/lib/validators/lab.js";

export const GET = clinicRoute("settings.manage", async (_req, ctx) => {
  requireModule(ctx, "lab");
  return json({ ok: true, settings: await getLabSettings(ctx.clinicId) });
});

export const PATCH = clinicRoute("settings.manage", async (req, ctx) => {
  requireModule(ctx, "lab");
  const body = labSettingsSchema.parse(await req.json());
  await saveLabSettings(ctx, body);
  return json({ ok: true, settings: await getLabSettings(ctx.clinicId) });
});
