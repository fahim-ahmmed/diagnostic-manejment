// পাবলিক (লগইন ছাড়া) পাসওয়ার্ড সেট: শুধু বৈধ রিসেট টোকেন + ক্লিনিকের নিজের হোস্ট থেকে।
import { apiRoute, json } from "@/lib/api.js";
import { AppError, notFound } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import { getTenantContext } from "@/lib/tenant/context.js";
import { writeAudit } from "@/lib/audit.js";
import { getStaffService } from "@/lib/staff/index.js";
import { redeemResetToken } from "@/lib/staff/reset.js";
import { resetPasswordSchema } from "@/lib/validators/staff.js";
import { getLimiter } from "@/lib/security/limiter.js";
import { clientIp, simplePolicy } from "@/lib/security/rate-limit.js";
import { trustProxy } from "@/lib/security/login-guard.js";

const POLICY = simplePolicy(10, 15 * 60 * 1000); // ১৫ মিনিটে ১০টা ভুল চেষ্টা

export const POST = apiRoute(async (req) => {
  const body = resetPasswordSchema.parse(await req.json());
  const ctx = await getTenantContext();
  if (!ctx.clinic) throw notFound();
  await connectDB();

  const ip = clientIp((h) => req.headers.get(h), { trustProxy: trustProxy() });
  const items = [{ key: `reset:${ctx.clinic.id}:${ip}`, policy: POLICY }];
  const limiter = getLimiter();
  const gate = await limiter.check(items);
  if (!gate.allowed) throw new AppError(429, "too_many_attempts", "অনেকবার ভুল চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন");

  try {
    const staff = await getStaffService();
    const { user, userId } = await redeemResetToken({ staff, clinicId: ctx.clinic.id, token: body.token, password: body.password });
    await writeAudit(
      { clinicId: ctx.clinic.id, user: { id: userId, name: user.name }, role: user.role },
      { action: "staff.password_reset", entity: "user", entityId: userId, note: "রিসেট লিংক দিয়ে পাসওয়ার্ড বদলানো হয়েছে" }
    );
    return json({ ok: true });
  } catch (err) {
    if (err instanceof AppError) await limiter.fail(items);
    throw err;
  }
});
