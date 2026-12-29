import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { superAdminRoute } from "@/lib/tenant/route.js";
import Clinic from "@/lib/models/Clinic.js";
import { topUpSchema } from "@/lib/validators/sms.js";
import { topUpCredits } from "@/lib/sms/credits.js";
import { writeAudit } from "@/lib/audit.js";

export const GET = superAdminRoute(async () => {
  const docs = await Clinic.find().select("name slug modules.sms limits.smsCredits").sort({ name: 1 }).lean();
  return json({
    ok: true,
    clinics: docs.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug, smsEnabled: c.modules?.sms === true, balance: c.limits?.smsCredits ?? 0 })),
  });
});

// সুপার-অ্যাডমিন টপ-আপ। অডিট লগ ক্লিনিকের নিজের লগে যায় (role: super_admin)।
export const POST = superAdminRoute(async (req, ctx) => {
  const body = topUpSchema.parse(await req.json());
  if (!(await Clinic.exists({ _id: body.clinicId }))) throw notFound("clinic_not_found", "ক্লিনিক পাওয়া যায়নি");
  const { balanceAfter } = await topUpCredits({ clinicId: body.clinicId, amount: body.amount, note: body.note, by: ctx.user });
  await writeAudit(
    { clinicId: body.clinicId, user: ctx.user, role: "super_admin" },
    { action: "sms.topup", entity: "sms_credits", after: { added: body.amount, balanceAfter }, note: body.note }
  );
  return json({ ok: true, balance: balanceAfter });
});
