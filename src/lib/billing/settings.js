// বিলিং সেটিংস ও টেমপ্লেট লোডার (সার্ভার)
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import DocTemplate from "../models/DocTemplate.js";
import { getModuleSettings } from "../settings/module-settings.js";
import { getActiveTemplate } from "../templates/service.js";
import { getTemplateDefault } from "../templates/registry.js";
import "./template-default.js"; // ডিফল্ট টেমপ্লেট নিবন্ধন
import { BILLING_DEFAULTS, resolveBillingSettings } from "./policy.js";
import { normalizeTemplateConfig } from "./template-config.js";

export async function getBillingSettings(clinicId) {
  const stored = await getModuleSettings(clinicId, "billing", {});
  return resolveBillingSettings({ ...BILLING_DEFAULTS, ...stored });
}

/** সক্রিয় টেমপ্লেট: { version, isDefault, config } — config সবসময় পরিষ্কার/পূর্ণ */
export async function getInvoiceTemplate(clinicId) {
  const t = await getActiveTemplate(clinicId, "invoice");
  return { version: t.version, isDefault: t.isDefault, config: normalizeTemplateConfig(t.config).config };
}

/**
 * নির্দিষ্ট ভার্সনের টেমপ্লেট (রিপ্রিন্টের জন্য, ইনভয়েসে সংরক্ষিত templateVersion)।
 * ভার্সন ০ = বিল্ট-ইন ডিফল্ট। ভার্সন খুঁজে না পেলে সক্রিয়টা (found:false সহ)।
 */
export async function getInvoiceTemplateVersion(clinicId, version) {
  if (!version) {
    return { version: 0, found: true, config: normalizeTemplateConfig(getTemplateDefault("invoice")).config };
  }
  await connectDB();
  const doc = await scoped(DocTemplate, clinicId).findOne({ type: "invoice", version }).lean();
  if (doc) return { version, found: true, config: normalizeTemplateConfig(doc.config).config };
  const active = await getInvoiceTemplate(clinicId);
  return { version: active.version, found: false, config: active.config };
}
