import { json } from "@/lib/api.js";
import { forbidden } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { hasPermission } from "@/lib/permissions.js";
import { invoiceCreateSchema } from "@/lib/validators/billing.js";
import { createInvoice } from "@/lib/billing/service.js";
import { listInvoices } from "@/lib/billing/queries.js";
import { createPatient } from "@/lib/patients/service.js";
import { normalizeBdPhone } from "@/lib/patients/phone.js";
import { scoped } from "@/lib/db/scoped.js";
import Invoice from "@/lib/models/Invoice.js";
import { getClinicBillQuota, getDhakaMonthKey } from "@/lib/config/plans.config.js";
import { toBnDigits } from "@/lib/money.js";

export const GET = clinicRoute("billing.view", async (req, ctx) => {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  return json({ ok: true, ...(await listInvoices(ctx.clinicId, sp)) });
});

export const POST = clinicRoute("billing.create", async (req, ctx) => {
  const body = invoiceCreateSchema.parse(await req.json());
  if (body.payments?.length && !hasPermission(ctx.role, "billing.pay")) {
    throw forbidden("permission_denied", "টাকা জমা নেওয়ার অনুমতি নেই: billing.pay");
  }

  // মাসিক বিল লিমিট যাচাই (বেসিক ৪০০, মিডিয়াম ৮০০, প্রিমিয়াম আনলিমিটেড + টপ-আপ)
  const monthKey = getDhakaMonthKey();
  const quota = getClinicBillQuota(ctx.clinic, monthKey);
  if (!quota.unlimited) {
    const usedThisMonth = await scoped(Invoice, ctx.clinicId).countDocuments({
      status: "active",
      date: { $regex: `^${monthKey}` },
    });
    if (usedThisMonth >= quota.totalAllowed) {
      throw forbidden(
        "bill_limit_reached",
        `এই মাসের বিল লিমিট (${toBnDigits(quota.totalAllowed)}টি) শেষ হয়ে গেছে। সাবস্ক্রিপশন পেজ থেকে অতিরিক্ত বিল টপ-আপ করুন অথবা প্যাকেজ আপগ্রেড করুন।`
      );
    }
  }

  let patientId = body.patientId;
  if (!patientId && body.walkInPatient) {
    const wp = body.walkInPatient;
    const cleanedPhone = wp.phone ? normalizeBdPhone(wp.phone) || wp.phone.trim() : "";
    const createdPatient = await createPatient(
      {
        clinicId: ctx.clinicId,
        prefix: ctx.clinic.settings?.patientPrefix || "P",
        userId: ctx.user.id,
      },
      {
        name: wp.name,
        age: Number.isFinite(wp.age) ? wp.age : 25,
        ageUnit: wp.ageUnit || "year",
        gender: wp.gender || "male",
        phone: cleanedPhone,
        address: wp.address || "",
      }
    );
    patientId = String(createdPatient._id);
  }

  const invoice = await createInvoice(ctx, { ...body, patientId });
  return json({ ok: true, invoice }, 201);
});
