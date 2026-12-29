import { timingSafeEqual } from "node:crypto";
import { json, apiRoute } from "@/lib/api.js";
import { connectDB } from "@/lib/db/connect.js";
import { forbidden, notFound, unauthorized } from "@/lib/errors.js";
import { getTenantContext } from "@/lib/tenant/context.js";
import { evaluateClinicAccess } from "@/lib/tenant/access.js";
import { requireClinicContext, requireModule, requirePermission } from "@/lib/tenant/guards.js";
import { serializeDoc } from "@/lib/serialize.js";
import { reconRunSchema } from "@/lib/validators/accounts.js";
import { runReconciliation } from "@/lib/accounts/reconciliation-service.js";

// Cron-ready: ক্লিনিকের নিজস্ব হোস্টে `Authorization: Bearer $CRON_SECRET` দিয়ে POST/GET (?date=YYYY-MM-DD, ডিফল্ট আজ)।
// সেশনসহ লগইন করা accounts.manage ইউজারও চালাতে পারে। CRON_SECRET সেট না থাকলে বেয়ারার পথ বন্ধ।
async function resolveContext(req) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) {
    const ctx = await requireClinicContext();
    requireModule(ctx, "accounts");
    requirePermission(ctx, "accounts.manage");
    return { ctx, source: "manual" };
  }
  const secret = process.env.CRON_SECRET || "";
  const given = Buffer.from(auth.slice(7).trim());
  const want = Buffer.from(secret);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) throw unauthorized("bad_cron_secret", "টোকেন ঠিক নয়");

  const t = await getTenantContext();
  if (!t.clinic) throw notFound("clinic_not_found");
  const access = evaluateClinicAccess(t.clinic);
  if (!access.allowed) throw forbidden(`clinic_${access.reason}`);
  const ctx = { clinic: t.clinic, clinicId: t.clinic.id, access, user: { id: "system", name: "cron" }, role: "system" };
  requireModule(ctx, "accounts");
  return { ctx, source: "cron" };
}

async function run(req, date) {
  const { ctx, source } = await resolveContext(req);
  await connectDB();
  const rec = await runReconciliation(ctx, { date, source });
  return json({ ok: true, status: rec.status, reconciliation: serializeDoc(rec) });
}

export const POST = apiRoute(async (req) => {
  const body = await req.json().catch(() => ({}));
  const { date } = reconRunSchema.parse(body ?? {});
  return run(req, date);
});

export const GET = apiRoute(async (req) => {
  const date = new URL(req.url).searchParams.get("date") || undefined;
  const { date: parsed } = reconRunSchema.parse({ date });
  return run(req, parsed);
});
