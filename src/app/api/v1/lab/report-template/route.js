import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { getActiveTemplate, saveTemplateVersion, listTemplateVersions } from "@/lib/templates/service.js";
import "@/lib/lab/report-template.js"; // ডিফল্ট নিবন্ধন
import { reportTemplateSchema } from "@/lib/validators/lab.js";

export const GET = clinicRoute("lab.view", async (_req, ctx) => {
  const [template, versions] = await Promise.all([
    getActiveTemplate(ctx.clinicId, "labReport"),
    listTemplateVersions(ctx.clinicId, "labReport"),
  ]);
  return json({ ok: true, template, versions });
});

export const PUT = clinicRoute("settings.manage", async (req, ctx) => {
  const body = reportTemplateSchema.parse(await req.json());
  return json({ ok: true, template: await saveTemplateVersion(ctx, "labReport", body) });
});
