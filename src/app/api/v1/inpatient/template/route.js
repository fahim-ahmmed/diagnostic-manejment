import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { getDischargeTemplate, saveDischargeTemplate } from "@/lib/inpatient/service.js";
import { dischargeTemplateSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "settings.manage" }, async (_req, ctx) => {
  const template = await getDischargeTemplate(ctx.clinicId);
  return json({ ok: true, template });
});

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "settings.manage" }, async (req, ctx) => {
  const config = dischargeTemplateSchema.parse(await req.json());
  const template = await saveDischargeTemplate(ctx, config);
  return json({ ok: true, template });
});
