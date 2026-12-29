import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import Clinic from "@/lib/models/Clinic.js";
import { invalidateClinicCache } from "@/lib/tenant/resolve.js";
import { settingsSchema } from "@/lib/validators/catalog.js";

async function readSettings(clinicId) {
  // ক্যাশ নয়, সরাসরি ডাটাবেস থেকে (এডিট ফর্মে সবসময় তাজা মান)
  const c = await Clinic.findById(clinicId).lean();
  return { contact: c.contact || {}, theme: c.theme || {}, settings: c.settings || {} };
}

export const GET = clinicRoute("dashboard.view", async (_req, ctx) => {
  return json({ ok: true, ...(await readSettings(ctx.clinicId)) });
});

// ক্লিনিক নিজে শুধু যোগাযোগ, থিম ও সেটিংস বদলাতে পারে (প্যাকেজ/মডিউল/মেয়াদ নয়)
export const PATCH = clinicRoute("settings.manage", async (req, ctx) => {
  const body = settingsSchema.parse(await req.json());
  const $set = {};
  for (const section of ["contact", "theme", "settings"]) {
    for (const [k, v] of Object.entries(body[section] ?? {})) $set[`${section}.${k}`] = v;
  }
  if (Object.keys($set).length) {
    await Clinic.updateOne({ _id: ctx.clinicId }, { $set }, { runValidators: true });
    invalidateClinicCache();
  }
  return json({ ok: true, ...(await readSettings(ctx.clinicId)) });
});
