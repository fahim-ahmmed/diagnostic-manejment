// SMS সেটিংস লোড/সেভ (সার্ভার)
import { getModuleSettings, saveModuleSettings } from "../settings/module-settings.js";
import { mergeSmsSettings, publicSmsSettings } from "./settings.js";

export async function loadSmsSettings(clinicId) {
  return mergeSmsSettings(await getModuleSettings(clinicId, "sms", {}));
}

export async function loadPublicSmsSettings(clinicId) {
  return publicSmsSettings(await loadSmsSettings(clinicId));
}

/** input = smsSettingsSchema এর ফলাফল। secret শুধু দিলে বদলায়; clearSecret দিলে মোছে। */
export async function saveSmsSettings(ctx, input) {
  const current = await loadSmsSettings(ctx.clinicId);
  const values = {};
  if (input.provider !== undefined) values.provider = input.provider;
  if (input.senderId !== undefined) values.senderId = input.senderId;
  if (input.clearSecret) values.secret = "";
  else if (input.secret !== undefined) values.secret = input.secret;
  if (input.templates) {
    const templates = { ...current.templates };
    for (const [k, t] of Object.entries(input.templates)) if (t) templates[k] = { enabled: t.enabled, text: t.text };
    values.templates = templates;
  }
  // saveModuleSettings অডিটে লেখে; "secret" কী অডিট-স্যানিটাইজারে বাদ যায় (src/lib/audit-sanitize.js)
  await saveModuleSettings(ctx, "sms", values);
  return loadPublicSmsSettings(ctx.clinicId);
}
