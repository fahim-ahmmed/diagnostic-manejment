import { apiRoute, json } from "@/lib/api.js";
import { connectDB } from "@/lib/db/connect.js";
import { requireSuperAdmin } from "@/lib/tenant/guards.js";
import PlatformSetting, { getPlatformSettings } from "@/lib/models/PlatformSetting.js";

export const GET = apiRoute(async () => {
  await requireSuperAdmin();
  await connectDB();
  const settings = await getPlatformSettings();
  return json({ ok: true, settings });
});

export const PUT = apiRoute(async (req) => {
  await requireSuperAdmin();
  const body = await req.json();
  await connectDB();

  const cleanDomain = String(body.mainDomain || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");

  const update = {
    bkashNumber: String(body.bkashNumber || "").trim(),
    nagadNumber: String(body.nagadNumber || "").trim(),
    supportPhone: String(body.supportPhone || "").trim(),
    supportWhatsapp: String(body.supportWhatsapp || "").trim(),
    supportEmail: String(body.supportEmail || "").trim(),
    paymentNote: String(body.paymentNote || "").trim(),
    announcement: String(body.announcement || "").trim(),
    mainDomain: cleanDomain,
    serverIp: String(body.serverIp || "").trim(),
  };

  await PlatformSetting.findOneAndUpdate(
    { key: "global" },
    { $set: update },
    { upsert: true, new: true }
  );

  const settings = await getPlatformSettings();
  return json({ ok: true, settings });
});
