import { connectDB } from "../db/connect.js";
import Clinic from "../models/Clinic.js";
import { invalidateClinicCache } from "../tenant/resolve.js";
import { writeAudit } from "../audit.js";
import { assertValidSettingsKey, assertValidSettingsValues } from "./keys.js";

/** Clinic.moduleSettings.<key> + ডিফল্ট (সরাসরি ডাটাবেস থেকে, ক্যাশ নয়) */
export async function getModuleSettings(clinicId, key, defaults = {}) {
  assertValidSettingsKey(key);
  await connectDB();
  const c = await Clinic.findById(clinicId).select("moduleSettings").lean();
  return { ...defaults, ...(c?.moduleSettings?.[key] ?? {}) };
}

/** শীর্ষ-স্তরের ফিল্ড ধরে মার্জ করে সেভ; ctx = requireClinicContext() ফলাফল */
export async function saveModuleSettings(ctx, key, values) {
  assertValidSettingsKey(key);
  assertValidSettingsValues(values);
  await connectDB();

  const before = (await Clinic.findById(ctx.clinicId).select("moduleSettings").lean())?.moduleSettings?.[key] ?? {};
  const $set = {};
  for (const [k, v] of Object.entries(values)) $set[`moduleSettings.${key}.${k}`] = v;
  if (Object.keys($set).length) {
    await Clinic.updateOne({ _id: ctx.clinicId }, { $set });
    invalidateClinicCache();
  }
  const after = (await Clinic.findById(ctx.clinicId).select("moduleSettings").lean())?.moduleSettings?.[key] ?? {};
  await writeAudit(ctx, { action: "settings.update", entity: `settings:${key}`, before, after });
  return after;
}
