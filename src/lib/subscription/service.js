// সাবস্ক্রিপশন সার্ভিস (server-only, শুধু সুপার-অ্যাডমিনের রুট থেকে)।
// প্রবেশাধিকারের সিদ্ধান্ত (গ্রেস/সাসপেনশন) tenant/access.js এ; এখানে শুধু মেয়াদ ও স্ট্যাটাস লেখা।
import mongoose from "mongoose";
import Clinic from "../models/Clinic.js";
import SubscriptionPayment from "../models/SubscriptionPayment.js";
import { scoped } from "../db/scoped.js";
import { writeAudit } from "../audit.js";
import { badRequest, conflict, notFound } from "../errors.js";
import { invalidateClinicCache, serializeClinic } from "../tenant/resolve.js";
import { computeRenewal, dhakaDateOf, endOfDayDhaka, laterExpiry, validatePeriod } from "./period.js";
import { classifySubscription } from "./status.js";
import { buildSubscriptionRows } from "./rows.js";

const auditCtx = (actor, clinicId) => ({ clinicId: String(clinicId), user: actor.user, role: "super_admin" });

function plainPayment(p) {
  return {
    id: String(p._id), clinicId: String(p.clinicId), amount: p.amount, method: p.method,
    periodStart: p.periodStart, periodEnd: p.periodEnd, txnRef: p.txnRef || "", note: p.note || "",
    receivedByName: p.receivedByName || "", createdAt: p.createdAt, expiresAtAfter: p.expiresAtAfter ?? null,
  };
}

async function loadClinic(clinicId) {
  if (!mongoose.isValidObjectId(clinicId)) throw notFound("clinic_not_found");
  const clinic = await Clinic.findById(clinicId).lean();
  if (!clinic) throw notFound("clinic_not_found");
  return clinic;
}

/** তালিকা + ফিল্টার + গণনা (সব ক্লিনিক; সুপার-অ্যাডমিনের জন্য) */
export async function listSubscriptions(opts = {}) {
  const [docs, sums] = await Promise.all([
    Clinic.find().lean(),
    // গ্লোবাল সারাংশ: সুপার-অ্যাডমিন ছাড়া এই ফাংশন কেউ ডাকে না (রুট superAdminRoute দিয়ে সুরক্ষিত)
    SubscriptionPayment.aggregate([
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$clinicId", last: { $first: "$$ROOT" }, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
  ]);
  const summary = {};
  for (const s of sums) summary[String(s._id)] = { last: plainPayment(s.last), total: s.total, count: s.count };
  const clinics = docs.map(serializeClinic);
  return buildSubscriptionRows(clinics, summary, opts);
}

export async function getClinicSubscription(clinicId, now = new Date()) {
  const clinic = serializeClinic(await loadClinic(clinicId));
  const history = await scoped(SubscriptionPayment, clinicId).find().sort({ createdAt: -1 }).limit(200).lean();
  return { clinic, info: classifySubscription(clinic, now), history: history.map(plainPayment) };
}

/**
 * পেমেন্ট রেকর্ড + নবায়ন। মেয়াদ কখনো কমে না ($max)।
 * months দিলে: "আজ ও বর্তমান মেয়াদের মধ্যে যেটা পরে" থেকে শুরু (period.js computeRenewal)।
 * periodStart/periodEnd দিলে: হাতে দেওয়া পিরিয়ড, মেয়াদ = max(বর্তমান, periodEnd এর শেষ মুহূর্ত)।
 */
export async function recordPayment(actor, clinicId, input, now = new Date()) {
  const before = await loadClinic(clinicId);
  const currentExp = before.subscription?.expiresAt ?? null;

  let periodStart, periodEnd, newExpiresAt;
  if (input.periodStart && input.periodEnd) {
    const v = validatePeriod(input.periodStart, input.periodEnd);
    if (!v.ok) throw badRequest(v.code, v.message);
    periodStart = input.periodStart;
    periodEnd = input.periodEnd;
    newExpiresAt = laterExpiry(currentExp, endOfDayDhaka(periodEnd));
  } else {
    const anchorDay = before.subscription?.startsAt
      ? Number(dhakaDateOf(before.subscription.startsAt).slice(8, 10))
      : undefined;
    const r = computeRenewal({ currentExpiresAt: currentExp, months: input.months, now, anchorDay });
    periodStart = r.periodStart;
    periodEnd = r.periodEnd;
    newExpiresAt = laterExpiry(currentExp, r.newExpiresAt);
  }

  // একই ফর্ম দুইবার সাবমিট ঠেকাতে
  const dup = await scoped(SubscriptionPayment, clinicId).findOne({
    amount: input.amount, periodStart, periodEnd, createdAt: { $gt: new Date(now.getTime() - 2 * 60 * 1000) },
  }).lean();
  if (dup) throw conflict("duplicate_payment", "একই পেমেন্ট এইমাত্র রেকর্ড হয়েছে");

  const payment = await scoped(SubscriptionPayment, clinicId).create({
    amount: input.amount, method: input.method, periodStart, periodEnd,
    txnRef: input.txnRef || "", note: input.note || "",
    receivedBy: actor.user.id, receivedByName: actor.user.name || "",
    expiresAtBefore: currentExp ?? undefined, expiresAtAfter: newExpiresAt,
  });

  const set = {};
  if (before.status === "trial") set.status = "active";
  if (before.status === "suspended" && input.reactivate) set.status = "active";
  const update = { $max: { "subscription.expiresAt": newExpiresAt } };
  if (Object.keys(set).length) update.$set = set;
  await Clinic.updateOne({ _id: before._id }, update);
  invalidateClinicCache();

  const after = await loadClinic(clinicId);
  await writeAudit(auditCtx(actor, clinicId), {
    action: "subscription.payment", entity: "clinic", entityId: clinicId,
    before: { status: before.status, expiresAt: currentExp },
    after: { status: after.status, expiresAt: after.subscription?.expiresAt, paymentId: String(payment._id), amount: input.amount, method: input.method, periodStart, periodEnd },
    note: input.note || undefined,
  });

  const clinic = serializeClinic(after);
  return { payment: plainPayment(payment), clinic, info: classifySubscription(clinic, now) };
}

export async function suspendClinic(actor, clinicId, reason, now = new Date()) {
  const before = await loadClinic(clinicId);
  const res = await Clinic.updateOne({ _id: before._id, status: { $ne: "suspended" } }, { $set: { status: "suspended" } });
  if (res.modifiedCount === 0) throw conflict("already_suspended", "ক্লিনিক আগেই স্থগিত");
  invalidateClinicCache();
  await writeAudit(auditCtx(actor, clinicId), {
    action: "subscription.suspend", entity: "clinic", entityId: clinicId,
    before: { status: before.status }, after: { status: "suspended" }, note: reason,
  });
  const clinic = serializeClinic(await loadClinic(clinicId));
  return { clinic, info: classifySubscription(clinic, now) };
}

/** আবার চালু। মেয়াদ পার হয়ে থাকলে চালু হলেও evaluateClinicAccess ঢুকতে দেবে না, তাই info.state ফেরত যায় (UI সতর্ক করে) */
export async function reactivateClinic(actor, clinicId, note = "", now = new Date()) {
  const before = await loadClinic(clinicId);
  const res = await Clinic.updateOne({ _id: before._id, status: "suspended" }, { $set: { status: "active" } });
  if (res.modifiedCount === 0) throw conflict("not_suspended", "ক্লিনিক স্থগিত নয়");
  invalidateClinicCache();
  await writeAudit(auditCtx(actor, clinicId), {
    action: "subscription.reactivate", entity: "clinic", entityId: clinicId,
    before: { status: "suspended" }, after: { status: "active" }, note: note || undefined,
  });
  const clinic = serializeClinic(await loadClinic(clinicId));
  return { clinic, info: classifySubscription(clinic, now) };
}
