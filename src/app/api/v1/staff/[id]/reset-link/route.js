import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { writeAudit } from "@/lib/audit.js";
import { getStaffService } from "@/lib/staff/index.js";
import { createResetLink } from "@/lib/staff/reset.js";

// পাসওয়ার্ড রিসেট লিংক তৈরি। লিংক শুধু এই উত্তরেই একবার দেখা যায় (ডাটাবেসে শুধু হ্যাশ)।
export const POST = clinicRoute("staff.manage", async (req, ctx, routeCtx) => {
  const { id } = await routeCtx.params;
  const staff = await getStaffService();
  const { token, expiresAt, userName } = await createResetLink({
    staff, clinic: ctx.clinic, actor: ctx.user, userId: id,
  });

  // স্কিম শুধু দেখানোর জন্য; হোস্ট ctx.host (Host হেডার) থেকে, x-forwarded-host নয়
  const fwd = req.headers.get("x-forwarded-proto");
  const host = ctx.host;
  const scheme = fwd === "http" || fwd === "https" ? fwd : /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https";
  const link = `${scheme}://${host}/reset-password/${token}`;

  await writeAudit(ctx, { action: "staff.reset_link", entity: "user", entityId: id, note: `রিসেট লিংক তৈরি (${userName})` });
  return json({ ok: true, link, expiresAt });
});
