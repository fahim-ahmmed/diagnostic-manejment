// রেফারেল সার্ভার-লজিক (DB)। সব কোয়েরি scoped() দিয়ে। ctx = requireClinicContext() এর ফল।
import mongoose from "mongoose";
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import { isDuplicateKey } from "../db/errors.js";
import { AppError, badRequest, conflict, notFound } from "../errors.js";
import { writeAudit } from "../audit.js";
import { getModuleSettings, saveModuleSettings } from "../settings/module-settings.js";
import { escapeRegex } from "../catalog/search.js";
import { todayDhaka } from "../opd/dates.js";
import Referrer from "../models/Referrer.js";
import Commission from "../models/Commission.js";
import CommissionPayout from "../models/CommissionPayout.js";
import Doctor from "../models/Doctor.js";
import Test from "../models/Test.js";
import { COMMISSION_DEFAULTS, normalizeCommissionSettings } from "./commission.js";
import { eligibleRecoveries, planPayout } from "./payout.js";
import { buildStatement, summarizeCommissions } from "./statement.js";
import { monthRange } from "../accounts/dates.js";

export const COMMISSION_SETTINGS_KEY = "commission";
export const PAGE_SIZE = 50;

const idStr = (v) => String(v);
const unique = (arr) => [...new Set(arr.map(idStr))];

// ---------- সেটিংস ----------
export async function getCommissionSettings(clinicId) {
  const raw = await getModuleSettings(clinicId, COMMISSION_SETTINGS_KEY, { ...COMMISSION_DEFAULTS });
  return normalizeCommissionSettings(raw);
}

export async function saveCommissionSettings(ctx, values) {
  await saveModuleSettings(ctx, COMMISSION_SETTINGS_KEY, values);
  return getCommissionSettings(ctx.clinicId);
}

// ---------- রেফারার ----------
export async function listReferrers(clinicId, { active, type, q } = {}) {
  await connectDB();
  const filter = {};
  if (active === true) filter.active = true;
  if (active === false) filter.active = false;
  if (type) filter.type = type;
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), "i") }, { phone: new RegExp(escapeRegex(q), "i") }];
  return scoped(Referrer, clinicId).find(filter).sort({ active: -1, name: 1 }).limit(1000).lean();
}

/** চুক্তি 5.3: GET /api/v1/referrers?active=1 এর আকার */
export async function referrerPickList(clinicId) {
  const list = await listReferrers(clinicId, { active: true });
  return list.map((r) => ({ id: idStr(r._id), name: r.name, type: r.type }));
}

export async function getReferrer(clinicId, id) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) throw notFound("referrer_not_found");
  const r = await scoped(Referrer, clinicId).findById(id).lean();
  if (!r) throw notFound("referrer_not_found");
  return r;
}

async function assertDoctorExists(clinicId, doctorId) {
  if (!doctorId) return;
  const d = await scoped(Doctor, clinicId).findById(doctorId).select("_id").lean();
  if (!d) throw badRequest("doctor_not_found", "এই ডাক্তার এই ক্লিনিকে নেই");
}

async function assertTestsExist(clinicId, rule) {
  const ids = unique([...(rule?.byTest ?? []).map((x) => x.testId), ...(rule?.flat ?? []).map((x) => x.testId)]);
  if (!ids.length) return;
  const found = await scoped(Test, clinicId).find({ _id: { $in: ids } }).select("_id").lean();
  if (found.length !== ids.length) throw badRequest("test_not_found", "রুলে এমন টেস্ট আছে যা এই ক্লিনিকের ক্যাটালগে নেই");
}

export async function createReferrer(ctx, body) {
  await connectDB();
  await assertDoctorExists(ctx.clinicId, body.doctorId);
  await assertTestsExist(ctx.clinicId, body.commissionRule);
  const data = { ...body };
  if (!data.doctorId) delete data.doctorId;
  try {
    const doc = await scoped(Referrer, ctx.clinicId).create({ ...data, createdBy: ctx.user?.id });
    const obj = doc.toObject();
    await writeAudit(ctx, { action: "referrer.create", entity: "referrer", entityId: obj._id, after: obj });
    return obj;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("doctor_already_linked", "এই ডাক্তারের জন্য আগেই রেফারার আছে");
    throw err;
  }
}

export async function updateReferrer(ctx, id, body) {
  await connectDB();
  const before = await getReferrer(ctx.clinicId, id);
  if (body.doctorId) await assertDoctorExists(ctx.clinicId, body.doctorId);
  if (body.commissionRule) await assertTestsExist(ctx.clinicId, body.commissionRule);

  const $set = { ...body };
  const $unset = {};
  if ("doctorId" in $set && !$set.doctorId) {
    delete $set.doctorId;
    $unset.doctorId = "";
  }
  if (body.type && body.type !== "doctor") $unset.doctorId = "";
  const update = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  if (!Object.keys(update).length) return before;

  try {
    const after = await scoped(Referrer, ctx.clinicId).findOneAndUpdate({ _id: id }, update, { new: true, runValidators: true }).lean();
    if (!after) throw notFound("referrer_not_found");
    await writeAudit(ctx, { action: "referrer.update", entity: "referrer", entityId: id, before, after });
    return after;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict("doctor_already_linked", "এই ডাক্তারের জন্য আগেই রেফারার আছে");
    throw err;
  }
}

/** কমিশন/পেআউটে ব্যবহৃত হলে মোছা যায় না (নিষ্ক্রিয় করুন) */
export async function deleteReferrer(ctx, id) {
  const before = await getReferrer(ctx.clinicId, id);
  const used =
    (await scoped(Commission, ctx.clinicId).countDocuments({ referrerId: id })) +
    (await scoped(CommissionPayout, ctx.clinicId).countDocuments({ referrerId: id }));
  if (used > 0) throw conflict("referrer_in_use", "এই রেফারারের কমিশনের ইতিহাস আছে; মুছতে না পেরে নিষ্ক্রিয় করুন");
  await scoped(Referrer, ctx.clinicId).deleteOne({ _id: id });
  await writeAudit(ctx, { action: "referrer.delete", entity: "referrer", entityId: id, before });
  return { ok: true };
}

// ---------- কমিশন তালিকা/সারাংশ ----------
function commissionFilter({ referrerId, status, from, to, q }) {
  const f = {};
  if (referrerId) f.referrerId = referrerId;
  if (status) f.status = status;
  if (from || to) f.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  if (q) f.invoiceNo = new RegExp(escapeRegex(q), "i");
  return f;
}

export async function listCommissions(clinicId, filters = {}, { page = 1, pageSize = PAGE_SIZE } = {}) {
  await connectDB();
  const f = commissionFilter(filters);
  const c = scoped(Commission, clinicId);
  const [items, total] = await Promise.all([
    c.find(f).sort({ date: -1, createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    c.countDocuments(f),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** CSV এর জন্য: ফিল্টারের সব (সর্বোচ্চ ১০,০০০) */
export async function listCommissionsAll(clinicId, filters = {}) {
  await connectDB();
  return scoped(Commission, clinicId).find(commissionFilter(filters)).sort({ date: -1 }).limit(10000).lean();
}

export async function getMonthSummary(clinicId, month) {
  await connectDB();
  const { from, to } = monthRange(month);
  const docs = await scoped(Commission, clinicId).find({ date: { $gte: from, $lte: to } }).limit(10000).lean();
  return { month, ...summarizeCommissions(docs) };
}

/** পেআউট স্ক্রিনের জন্য: রেফারারের সব বকেয়া কমিশন + কাটা যাওয়ার মতো recovery */
export async function getPayable(clinicId, referrerId) {
  await connectDB();
  const referrer = await getReferrer(clinicId, referrerId);
  const cs = scoped(Commission, clinicId);
  const [due, ownWithRecovery, foreign] = await Promise.all([
    cs.find({ referrerId, status: "due" }).sort({ date: 1 }).limit(2000).lean(),
    cs.find({ referrerId, "recoveries.status": "pending" }).limit(2000).lean(),
    referrer.doctorId
      ? cs.find({
          referrerId: { $ne: referrer._id },
          recoveries: { $elemMatch: { kind: "discount_doctor", doctorId: String(referrer.doctorId), status: "pending" } },
        }).limit(2000).lean()
      : Promise.resolve([]),
  ]);
  const recoveries = eligibleRecoveries([...ownWithRecovery, ...foreign], { referrerId: idStr(referrer._id), doctorId: referrer.doctorId ? idStr(referrer.doctorId) : "" });
  return { referrer, due, recoveries };
}

// ---------- পেআউট ----------
async function rollbackPayout(cs, payoutId) {
  await cs.updateMany({ payoutId, status: "paid" }, { $set: { status: "due" }, $unset: { payoutId: "", paidAt: "", paidAmount: "" } });
  await cs.updateMany(
    { "recoveries.payoutId": payoutId },
    { $set: { "recoveries.$[r].status": "pending" }, $unset: { "recoveries.$[r].payoutId": "", "recoveries.$[r].settledAt": "" } },
    { arrayFilters: [{ "r.payoutId": payoutId }] }
  );
}

/**
 * পেআউট রেকর্ড করে নির্বাচিত কমিশনকে paid চিহ্নিত করে — প্রতিটা কমিশন ঠিক একবারই।
 * পদ্ধতি: প্রতিটা কমিশনে শর্তসাপেক্ষ আপডেট (status=due ও অঙ্ক অপরিবর্তিত থাকলে তবেই paid);
 * একটাও ফেল করলে নিজের করা সব পরিবর্তন ফেরত (compare-and-set, ট্রানজেকশন লাগে না)।
 * দুটো একযোগী পেআউট একই কমিশন বাছলে একটাই জেতে।
 */
export async function createPayout(ctx, input) {
  await connectDB();
  const clinicId = ctx.clinicId;
  const referrer = await getReferrer(clinicId, input.referrerId);
  const cs = scoped(Commission, clinicId);

  const ids = unique(input.commissionIds);
  const commissions = await cs.find({ _id: { $in: ids }, referrerId: referrer._id }).lean();
  // সবসময় একই ক্রমে দাবি করা হয়, তাই একযোগী দুই পেআউটের একটাই সব কমিশন পায় (দুটোই ব্যর্থ হয় না)
  commissions.sort((a, b) => (idStr(a._id) < idStr(b._id) ? -1 : 1));
  if (commissions.length !== ids.length) throw conflict("commission_not_found", "কিছু কমিশন এই রেফারারের নয় বা পাওয়া যায়নি");

  const wanted = input.recoveries ?? [];
  let selectedRecs = [];
  if (wanted.length) {
    const holders = await cs.find({ _id: { $in: unique(wanted.map((r) => r.commissionId)) } }).lean();
    const eligible = eligibleRecoveries(holders, { referrerId: idStr(referrer._id), doctorId: referrer.doctorId ? idStr(referrer.doctorId) : "" });
    const byKey = new Map(eligible.map((r) => [`${r.commissionId}:${r.recoveryId}`, r]));
    for (const w of wanted) {
      const hit = byKey.get(`${w.commissionId}:${w.recoveryId}`);
      if (!hit) throw conflict("recovery_not_available", "কর্তনের একটি এন্ট্রি আর পাওয়া যাচ্ছে না (হয়তো আগেই সমন্বয় হয়েছে)");
      selectedRecs.push(hit);
    }
    selectedRecs = [...new Map(selectedRecs.map((r) => [r.recoveryId, r])).values()];
  }

  const plan = planPayout({ commissions, recoveries: selectedRecs, expectedAmount: input.amount });
  if (!plan.ok) {
    const status = plan.code === "not_due" || plan.code === "amount_mismatch" ? 409 : 400;
    throw new AppError(status, plan.code, plan.message);
  }

  const payoutId = new mongoose.Types.ObjectId();
  const now = new Date();
  try {
    for (const c of commissions) {
      const r = await cs.updateOne(
        { _id: c._id, status: "due", amount: c.amount, adjustment: c.adjustment ?? 0 },
        { $set: { status: "paid", payoutId, paidAt: now, paidAmount: plan.paidAmounts[idStr(c._id)] } }
      );
      if (r.modifiedCount !== 1) throw conflict("commission_changed", `ইনভয়েস ${c.invoiceNo}: কমিশন ইতিমধ্যে পরিশোধ হয়েছে বা বদলে গেছে`);
    }
    for (const rec of selectedRecs) {
      const r = await cs.updateOne(
        { _id: rec.commissionId, recoveries: { $elemMatch: { _id: rec.recoveryId, status: "pending" } } },
        { $set: { "recoveries.$.status": "settled", "recoveries.$.payoutId": payoutId, "recoveries.$.settledAt": now } }
      );
      if (r.modifiedCount !== 1) throw conflict("recovery_changed", "কর্তনের একটি এন্ট্রি ইতিমধ্যে সমন্বয় হয়ে গেছে");
    }
    const payout = await scoped(CommissionPayout, clinicId).create({
      _id: payoutId,
      referrerId: referrer._id,
      referrerName: referrer.name,
      amount: plan.net,
      gross: plan.gross,
      deductions: plan.deductions,
      method: input.method,
      note: input.note ?? "",
      date: input.date || todayDhaka(),
      commissionIds: commissions.map((c) => c._id),
      recoveries: selectedRecs.map((r) => ({ commissionId: r.commissionId, recoveryId: r.recoveryId, kind: r.kind, amount: r.amount })),
      paidByName: ctx.user?.name ?? "",
      createdBy: ctx.user?.id,
    });
    const obj = payout.toObject();
    await writeAudit(ctx, { action: "referral.payout", entity: "commissionPayout", entityId: obj._id, after: { ...obj, commissionCount: commissions.length } });
    return obj;
  } catch (err) {
    try {
      await rollbackPayout(cs, payoutId);
    } catch (rbErr) {
      console.error("[referral] পেআউট রোলব্যাক ব্যর্থ — ম্যানুয়াল পরীক্ষা দরকার:", String(payoutId), rbErr);
    }
    throw err;
  }
}

export async function listPayouts(clinicId, { referrerId, page = 1 } = {}) {
  await connectDB();
  const f = referrerId ? { referrerId } : {};
  const p = scoped(CommissionPayout, clinicId);
  const [items, total] = await Promise.all([
    p.find(f).sort({ date: -1, createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    p.countDocuments(f),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

// ---------- স্টেটমেন্ট ----------
export async function loadStatement(clinicId, { referrerId, from, to }) {
  await connectDB();
  const referrer = await getReferrer(clinicId, referrerId);
  const cs = scoped(Commission, clinicId);
  const [commissions, ownRecoveries, foreign] = await Promise.all([
    cs.find({ referrerId, date: { $gte: from, $lte: to } }).sort({ date: 1 }).limit(5000).lean(),
    cs.find({ referrerId, "recoveries.status": "pending" }).limit(2000).lean(),
    referrer.doctorId
      ? cs.find({
          referrerId: { $ne: referrer._id },
          recoveries: { $elemMatch: { kind: "discount_doctor", doctorId: String(referrer.doctorId), status: "pending" } },
        }).limit(2000).lean()
      : Promise.resolve([]),
  ]);
  return buildStatement({
    referrer: { id: idStr(referrer._id), name: referrer.name, type: referrer.type, phone: referrer.phone, doctorId: referrer.doctorId ? idStr(referrer.doctorId) : "" },
    commissions,
    foreignCommissions: [...ownRecoveries, ...foreign],
    from,
    to,
  });
}
