import mongoose from "mongoose";
import { apiRoute, json } from "@/lib/api.js";
import { badRequest, notFound } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import { requireSuperAdmin } from "@/lib/tenant/guards.js";
import Clinic from "@/lib/models/Clinic.js";
import SubscriptionPayment from "@/lib/models/SubscriptionPayment.js";
import PaymentRequest from "@/lib/models/PaymentRequest.js";
import { PLANS, modulesForPlan, limitsForPlan, getDhakaMonthKey } from "@/lib/config/plans.config.js";
import { computeRenewal, laterExpiry } from "@/lib/subscription/period.js";
import { invalidateClinicCache, serializeClinic } from "@/lib/tenant/resolve.js";

export const POST = apiRoute(async (req, { params }) => {
  const ctx = await requireSuperAdmin();
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) throw notFound("clinic_not_found", "ক্লিনিক পাওয়া যায়নি");

  const body = await req.json();
  const action = String(body.action || "");
  await connectDB();

  const clinic = await Clinic.findById(id);
  if (!clinic) throw notFound("clinic_not_found", "ক্লিনিক পাওয়া যায়নি");

  if (action === "suspend") {
    clinic.status = "suspended";
    await clinic.save();
    invalidateClinicCache();
    return json({ ok: true, clinic: serializeClinic(clinic.toObject()) });
  }

  if (action === "activate") {
    clinic.status = "active";
    await clinic.save();
    invalidateClinicCache();
    return json({ ok: true, clinic: serializeClinic(clinic.toObject()) });
  }

  if (action === "change_plan") {
    const nextPlan = String(body.plan || "");
    if (!PLANS[nextPlan]) throw badRequest("invalid_plan", "সঠিক প্যাকেজ দিন");
    clinic.plan = nextPlan;
    clinic.modules = modulesForPlan(nextPlan);
    clinic.limits = limitsForPlan(nextPlan);
    await clinic.save();
    invalidateClinicCache();
    return json({ ok: true, clinic: serializeClinic(clinic.toObject()) });
  }

  if (action === "update_overrides") {
    const ms = { ...(clinic.moduleSettings || {}) };
    ms.overrides = { ...(ms.overrides || {}), ...(body.overrides || {}) };
    if (Number.isFinite(Number(body.addExtraBills)) && Number(body.addExtraBills) > 0) {
      const mKey = getDhakaMonthKey();
      const prev = ms.extraBillsMonth === mKey ? Number(ms.extraBillsCount || 0) : 0;
      ms.extraBillsMonth = mKey;
      ms.extraBillsCount = prev + Number(body.addExtraBills);
    }
    clinic.moduleSettings = ms;
    clinic.markModified("moduleSettings");
    await clinic.save();
    invalidateClinicCache();
    return json({ ok: true, clinic: serializeClinic(clinic.toObject()) });
  }

  if (action === "approve_bill_topup") {
    const extraBills = Math.max(1, Number(body.extraBills) || 100);
    const amountBdt = Math.max(0, Number(body.amountBdt) || extraBills * 2);
    const mKey = getDhakaMonthKey();
    const ms = { ...(clinic.moduleSettings || {}) };
    const prev = ms.extraBillsMonth === mKey ? Number(ms.extraBillsCount || 0) : 0;
    ms.extraBillsMonth = mKey;
    ms.extraBillsCount = prev + extraBills;
    clinic.moduleSettings = ms;
    clinic.markModified("moduleSettings");
    await clinic.save();

    await SubscriptionPayment.create({
      clinicId: clinic._id,
      amount: Math.round(amountBdt * 100),
      method: ["cash", "bkash", "nagad", "bank", "card", "other"].includes(body.method) ? body.method : "bkash",
      periodStart: mKey,
      periodEnd: mKey,
      txnRef: String(body.trxId || "").trim(),
      note: `অতিরিক্ত বিল টপ-আপ (+${extraBills}টি বিল)`,
      receivedBy: ctx.user.id,
      receivedByName: ctx.user.name || "Super Admin",
    });

    if (body.requestId && mongoose.isValidObjectId(body.requestId)) {
      await PaymentRequest.updateOne(
        { _id: body.requestId, clinicId: clinic._id },
        { $set: { status: "approved", reviewedBy: ctx.user.name || ctx.user.id, reviewedAt: new Date() } }
      );
    }

    invalidateClinicCache();
    return json({ ok: true, extraBillsAdded: extraBills, totalExtraThisMonth: ms.extraBillsCount });
  }

  if (action === "reject_request") {
    if (body.requestId && mongoose.isValidObjectId(body.requestId)) {
      await PaymentRequest.updateOne(
        { _id: body.requestId, clinicId: clinic._id },
        { $set: { status: "rejected", reviewedBy: ctx.user.name || ctx.user.id, reviewedAt: new Date() } }
      );
    }
    return json({ ok: true });
  }

  if (action === "renew") {
    const months = Math.max(1, Math.min(24, Number(body.months) || 1));
    const planKey = body.plan && PLANS[body.plan] ? body.plan : clinic.plan;
    const planPrice = PLANS[planKey]?.priceBdt || 990;
    const amountBdt = Number.isFinite(Number(body.amountBdt)) && Number(body.amountBdt) >= 0
      ? Number(body.amountBdt)
      : planPrice * months;

    const before = clinic.subscription?.expiresAt ? new Date(clinic.subscription.expiresAt) : undefined;
    const { periodStart, periodEnd, newExpiresAt } = computeRenewal({
      currentExpiresAt: before,
      months,
    });
    const after = laterExpiry(before, newExpiresAt);

    clinic.status = "active";
    if (planKey !== clinic.plan && PLANS[planKey]) {
      clinic.plan = planKey;
      clinic.modules = modulesForPlan(planKey);
      clinic.limits = limitsForPlan(planKey);
    }
    clinic.subscription = {
      ...(clinic.subscription?.toObject ? clinic.subscription.toObject() : clinic.subscription || {}),
      startsAt: clinic.subscription?.startsAt || new Date(),
      expiresAt: after,
    };
    await clinic.save();

    await SubscriptionPayment.create({
      clinicId: clinic._id,
      amount: Math.round(amountBdt * 100),
      method: ["cash", "bkash", "nagad", "bank", "card", "other"].includes(body.method) ? body.method : "bkash",
      periodStart,
      periodEnd,
      txnRef: String(body.trxId || "").trim(),
      note: String(body.note || "কুইক রিনিউ (মাদার কন্ট্রোলার)").trim(),
      receivedBy: ctx.user.id,
      receivedByName: ctx.user.name || "Super Admin",
      expiresAtBefore: before,
      expiresAtAfter: after,
    });

    if (body.requestId && mongoose.isValidObjectId(body.requestId)) {
      await PaymentRequest.updateOne(
        { _id: body.requestId, clinicId: clinic._id },
        { $set: { status: "approved", reviewedBy: ctx.user.name || ctx.user.id, reviewedAt: new Date() } }
      );
    }

    invalidateClinicCache();
    return json({ ok: true, clinic: serializeClinic(clinic.toObject()), periodStart, periodEnd });
  }

  throw badRequest("invalid_action", "অজানা অ্যাকশন");
});
