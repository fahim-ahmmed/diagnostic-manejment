import { json } from "@/lib/api.js";
import { badRequest, notFound } from "@/lib/errors.js";
import { billingGuardedRoute } from "@/lib/billing/route.js";
import { templateSaveSchema } from "@/lib/validators/billing.js";
import { listTemplateVersions, saveTemplateVersion } from "@/lib/templates/service.js";
import { getInvoiceTemplate, getInvoiceTemplateVersion } from "@/lib/billing/settings.js";
import { normalizeTemplateConfig } from "@/lib/billing/template-config.js";

// GET: সক্রিয় টেমপ্লেট + ভার্সন তালিকা; ?version=N দিলে সেই ভার্সনের কনফিগ
export const GET = billingGuardedRoute("settings.manage", async (req, ctx) => {
  const v = new URL(req.url).searchParams.get("version");
  if (v !== null) {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw badRequest("invalid_version", "ভার্সন ঠিক নয়");
    const t = await getInvoiceTemplateVersion(ctx.clinicId, n);
    if (!t.found) throw notFound("version_not_found", "এই ভার্সন পাওয়া যায়নি");
    return json({ ok: true, version: t.version, config: t.config });
  }
  const [active, versions] = await Promise.all([getInvoiceTemplate(ctx.clinicId), listTemplateVersions(ctx.clinicId, "invoice", 50)]);
  return json({ ok: true, active, versions });
});

// POST: নতুন ভার্সন সেভ (আগেরগুলো ইতিহাসে থাকে)
export const POST = billingGuardedRoute("settings.manage", async (req, ctx) => {
  const { config } = templateSaveSchema.parse(await req.json());
  const res = normalizeTemplateConfig(config);
  if (!res.ok) throw badRequest("invalid_template", res.errors.join(" | "));
  const saved = await saveTemplateVersion(ctx, "invoice", res.config);
  return json({ ok: true, version: saved.version, config: res.config }, 201);
});
