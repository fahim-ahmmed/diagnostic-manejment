import { apiRoute, json } from "@/lib/api.js";
import { conflict } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { requireSuperAdmin } from "@/lib/tenant/guards.js";
import { serializeClinic, invalidateClinicCache } from "@/lib/tenant/resolve.js";
import { createClinicSchema } from "@/lib/validators/clinic.js";
import { modulesForPlan, limitsForPlan, TRIAL_DAYS } from "@/lib/config/plans.config.js";
import { addDaysStr, endOfDayDhaka, todayDhakaStr } from "@/lib/subscription/period.js";
import {
  assertCustomDomainAllowed, createUserWithRole, deleteUserByEmail,
  findUserByEmail, validatedModules,
} from "@/lib/clinics.js";

export const GET = apiRoute(async () => {
  await requireSuperAdmin();
  await connectDB();
  const docs = await Clinic.find().sort({ createdAt: -1 }).lean();
  return json({ ok: true, clinics: docs.map(serializeClinic) });
});

export const POST = apiRoute(async (req) => {
  const ctx = await requireSuperAdmin();
  const body = createClinicSchema.parse(await req.json());
  await connectDB();

  const customDomain = body.customDomain || undefined;
  assertCustomDomainAllowed(customDomain);

  const modules = validatedModules(
    body.modules ?? modulesForPlan(body.plan, { hospital: body.hospital })
  );

  if (await Clinic.exists({ slug: body.slug })) throw conflict("slug_exists", "এই slug আগেই ব্যবহার হয়েছে");
  if (customDomain && (await Clinic.exists({ customDomain }))) throw conflict("domain_exists", "এই ডোমেইন আগেই যুক্ত আছে");

  // সব ইমেইল আগে চেক করে নিই (ম্যানেজার + প্রাথমিক স্টাফ)
  const allEmails = [body.admin.email, ...(body.staff || []).map((s) => s.email)];
  const uniqueEmails = new Set(allEmails);
  if (uniqueEmails.size !== allEmails.length) {
    throw conflict("duplicate_email", "ম্যানেজার ও স্টাফদের ইমেইল আলাদা হতে হবে");
  }
  for (const em of allEmails) {
    if (await findUserByEmail(em)) {
      throw conflict("email_exists", `এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে: ${em}`);
    }
  }

  const defaultTrialEnd = endOfDayDhaka(addDaysStr(todayDhakaStr(), TRIAL_DAYS));
  const expiresAt = body.expiresAt ? endOfDayDhaka(String(body.expiresAt).slice(0, 10)) : defaultTrialEnd;
  const planLimits = limitsForPlan(body.plan);

  const clinic = await Clinic.create({
    name: body.name,
    slug: body.slug,
    customDomain,
    status: body.status || "trial",
    plan: body.plan,
    modules,
    limits: {
      ...planLimits,
      maxStaff: body.maxStaff ?? planLimits.maxStaff,
    },
    contact: {
      phone: body.contact?.phone || "",
      email: body.contact?.email || body.admin.email,
      address: body.contact?.address || "",
    },
    theme: {
      primaryColor: body.theme?.primaryColor || "#0f766e",
      workingHour: body.theme?.workingHour || "7:00 am to 11:00 pm",
    },
    settings: {
      currency: "BDT",
      invoicePrefix: (body.settings?.invoicePrefix || "INV").toUpperCase(),
      taxPercent: 0,
      printSize: "A4",
    },
    subscription: {
      startsAt: new Date(),
      expiresAt,
      graceDays: body.graceDays ?? 3,
    },
    createdBy: ctx.user.id,
  });

  const createdUsers = [];
  try {
    await createUserWithRole({
      name: body.admin.name,
      email: body.admin.email,
      password: body.admin.password,
      role: "clinic_admin",
      clinicId: clinic._id,
    });
    createdUsers.push(body.admin.email);

    for (const st of body.staff || []) {
      await createUserWithRole({
        name: st.name,
        email: st.email,
        password: st.password,
        role: st.role,
        clinicId: clinic._id,
      });
      createdUsers.push(st.email);
    }
  } catch (err) {
    await Clinic.deleteOne({ _id: clinic._id });
    for (const em of createdUsers) {
      await deleteUserByEmail(em).catch(() => {});
    }
    throw err;
  }

  invalidateClinicCache();
  return json(
    {
      ok: true,
      clinic: serializeClinic(clinic.toObject()),
      createdCount: createdUsers.length,
    },
    201
  );
});
