import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { mergeWebsiteConfig, SECTION_META, WEBSITE_THEMES } from "@/lib/website/defaults.js";

function str(v, max = 500) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function color(v, fallback) {
  const s = str(v, 20);
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

export const GET = clinicRoute("settings.manage", async (_req, ctx) => {
  await connectDB();
  const clinic = await Clinic.findById(ctx.clinicId).lean();
  return json({ ok: true, website: mergeWebsiteConfig(clinic) });
});

export const PUT = clinicRoute("settings.manage", async (req, ctx) => {
  const raw = await req.json();
  await connectDB();
  const clinic = await Clinic.findById(ctx.clinicId).lean();
  const current = mergeWebsiteConfig(clinic);

  const themePreset = WEBSITE_THEMES[raw?.themePreset] ? raw.themePreset : current.themePreset;
  const themeDef = WEBSITE_THEMES[themePreset];

  const sections = Array.isArray(raw?.sections)
    ? raw.sections
        .filter((s) => s && SECTION_META[s.id])
        .map((s) => ({ id: s.id, enabled: s.enabled !== false }))
    : current.sections;

  const customBlocks = Array.isArray(raw?.customBlocks)
    ? raw.customBlocks.slice(0, 8).map((b, i) => ({
        id: str(b?.id, 40) || `blk-${Date.now()}-${i}`,
        badge: str(b?.badge, 60),
        title: str(b?.title, 120),
        subtitle: str(b?.subtitle, 300),
        ctaText: str(b?.ctaText, 50),
        ctaLink: str(b?.ctaLink, 240),
      }))
    : current.customBlocks;

  const clean = {
    enabled: raw?.enabled === true,
    themePreset,
    primaryColor: color(raw?.primaryColor, themeDef.primaryColor),
    secondaryColor: color(raw?.secondaryColor, themeDef.secondaryColor),
    accentColor: color(raw?.accentColor, themeDef.accentColor),
    heroBg: color(raw?.heroBg, themeDef.heroBg),
    heroBadge: str(raw?.heroBadge, 120),
    heroTitle: str(raw?.heroTitle, 160),
    heroSubtitle: str(raw?.heroSubtitle, 400),
    heroImageUrl: str(raw?.heroImageUrl, 500),
    hotline: str(raw?.hotline, 40),
    whatsapp: str(raw?.whatsapp, 40),
    email: str(raw?.email, 120),
    address: str(raw?.address, 300),
    openingHours: str(raw?.openingHours, 160),
    aboutText: str(raw?.aboutText, 1000),
    facebookUrl: str(raw?.facebookUrl, 300),
    googleMapEmbedUrl: str(raw?.googleMapEmbedUrl, 600),
    showTestPrices: raw?.showTestPrices !== false,
    showDoctorFees: raw?.showDoctorFees !== false,
    showOnlineBooking: raw?.showOnlineBooking !== false,
    sections,
    customBlocks,
  };

  await Clinic.updateOne(
    { _id: ctx.clinicId },
    { $set: { "moduleSettings.publicWebsite": clean } }
  );

  return json({ ok: true, website: mergeWebsiteConfig({ ...clinic, moduleSettings: { ...(clinic?.moduleSettings || {}), publicWebsite: clean } }) });
});
