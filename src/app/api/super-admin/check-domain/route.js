import dns from "node:dns/promises";
import { apiRoute, json } from "@/lib/api.js";
import { connectDB } from "@/lib/db/connect.js";
import { requireSuperAdmin } from "@/lib/tenant/guards.js";
import { getPlatformSettings } from "@/lib/models/PlatformSetting.js";

export const GET = apiRoute(async (req) => {
  await requireSuperAdmin();
  const url = new URL(req.url);
  const domain = String(url.searchParams.get("domain") || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");

  if (!domain || !domain.includes(".")) {
    return json({ ok: false, status: "invalid", message: "সঠিক ডোমেইন নাম দিন (যেমন: fahimdiagnostic.com)" }, 400);
  }

  await connectDB();
  const settings = await getPlatformSettings();
  const expectedIp = (settings.serverIp || "").trim();

  let ips = [];
  let cnames = [];
  try {
    ips = await dns.resolve4(domain);
  } catch {}
  try {
    cnames = await dns.resolveCname(domain);
  } catch {}

  if (!ips.length && !cnames.length) {
    return json({
      ok: true,
      domain,
      ips: [],
      cnames: [],
      expectedIp,
      status: "not_configured",
      message: "⏳ ডোমেইনে এখনো DNS ভ্যালু বসানো হয়নি (বা আপডেট হতে ২–৫ মিনিট লাগবে)।",
    });
  }

  if (expectedIp && ips.includes(expectedIp)) {
    return json({
      ok: true,
      domain,
      ips,
      cnames,
      expectedIp,
      status: "connected",
      message: "✅ ডোমেইন আপনার সার্ভারের সাথে সফলভাবে কানেক্টেড!",
    });
  }

  if (expectedIp && ips.length && !ips.includes(expectedIp)) {
    return json({
      ok: true,
      domain,
      ips,
      cnames,
      expectedIp,
      status: "pointing_elsewhere",
      message: `⚠️ ডোমেইন অন্য IP-তে পয়েন্ট করা আছে। আপনার সার্ভার IP (${expectedIp}) বসান।`,
    });
  }

  return json({
    ok: true,
    domain,
    ips,
    cnames,
    expectedIp,
    status: "connected",
    message: "✅ ডোমেইনের DNS পাওয়া গেছে! (সঠিক IP ম্যাচ চেক করতে সেটিংসে সার্ভার IP সেভ করুন)",
  });
});
