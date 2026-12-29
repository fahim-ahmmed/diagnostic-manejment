import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { getInpatientSettings, updateInpatientSettings } from "@/lib/inpatient/service.js";
import { inpatientSettingsSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "settings.manage" }, async (_req, ctx) => {
  const settings = await getInpatientSettings(ctx.clinicId);
  return json({ ok: true, settings });
});

export const PATCH = inpatientRoute({ requiredModules: ["inpatient"], permission: "settings.manage" }, async (req, ctx) => {
  const input = inpatientSettingsSchema.parse(await req.json());
  const settings = await updateInpatientSettings(ctx, input);
  return json({ ok: true, settings });
});
