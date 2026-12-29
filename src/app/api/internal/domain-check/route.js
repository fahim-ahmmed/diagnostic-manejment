// Caddy On-Demand TLS "ask" এন্ডপয়েন্ট: GET /api/internal/domain-check?domain=<host>
// 200 শুধু পরিচিত হোস্টের জন্য (অ্যাডমিন, রুট, ক্লিনিকের slug সাবডোমেইন, ক্লিনিকের customDomain), বাকি সব 404।
// অ্যাক্সেস: INTERNAL_SECRET থাকলে x-internal-secret হেডার (বা ?token=), না থাকলে শুধু লোকালহোস্ট। বাইরে থেকে 404।
import { connectDB } from "@/lib/db/connect.js";
import { isInternalAuthorized } from "@/lib/security/internal-auth.js";
import { isKnownDomain } from "@/lib/ops/domain-check.js";
import { clinicDomainLookup } from "@/lib/ops/domain-lookup.js";


const PROXY_HEADERS = ["x-forwarded-for", "x-forwarded-host", "x-real-ip", "forwarded"];
const text = (body, status) => new Response(body, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });

export async function GET(req) {
  const url = new URL(req.url);
  const authorized = isInternalAuthorized({
    secret: process.env.INTERNAL_SECRET,
    headerValue: req.headers.get("x-internal-secret"),
    tokenParam: url.searchParams.get("token"),
    host: req.headers.get("host"),
    hasProxyHeaders: PROXY_HEADERS.some((h) => req.headers.get(h)),
  });
  if (!authorized) return text("Not found", 404); // অস্তিত্বই ফাঁস করি না

  try {
    await connectDB();
    const ok = await isKnownDomain(url.searchParams.get("domain"), {
      rootDomain: process.env.ROOT_DOMAIN,
      adminHost: process.env.ADMIN_HOST,
      lookup: clinicDomainLookup,
    });
    return ok ? text("ok", 200) : text("unknown domain", 404);
  } catch (err) {
    console.error("[domain-check] error:", err?.message || err);
    return text("error", 503); // Caddy 200 ছাড়া কিছুতেই সার্টিফিকেট তোলে না
  }
}
