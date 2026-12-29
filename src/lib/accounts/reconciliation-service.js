// দৈনিক রিকনসিলিয়েশন (doc section 9.1): ডেটা সংগ্রহ → pure চেক (reconcile.js) → Reconciliation রেকর্ড।
import mongoose from "mongoose";
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import { isDuplicateKey } from "../db/errors.js";
import { badRequest, conflict, notFound } from "../errors.js";
import { writeAudit } from "../audit.js";
import Clinic from "../models/Clinic.js";
import Commission from "../models/Commission.js";
import CommissionPayout from "../models/CommissionPayout.js";
import CashClosing from "../models/CashClosing.js";
import Reconciliation from "../models/Reconciliation.js";
import { getInvoicesByIds, getInvoicesCreatedOn, getPaymentsForInvoices, getPaymentsOn } from "./invoice-access.js";
import { nextReconciliationState, runChecks, validateReason } from "./reconcile.js";
import { isValidDateString, todayDhaka } from "./dates.js";
import { getCommissionSettings } from "../referral/service.js";

const idStr = (v) => String(v);

/** একটা দিনের চেক চালায় ও সংরক্ষণ করে। ফেরত: Reconciliation ডক (lean) */
export async function runReconciliation(ctx, { date, source = "manual" } = {}) {
  await connectDB();
  const day = date ?? todayDhaka();
  if (!isValidDateString(day)) throw badRequest("invalid_date", "তারিখ ঠিক নয়");
  if (day > todayDhaka()) throw badRequest("future_date", "ভবিষ্যতের তারিখের চেক চলে না");
  const clinicId = ctx.clinicId;

  const clinic = ctx.clinic?.modules ? ctx.clinic : await Clinic.findById(clinicId).select("modules").lean();
  const referralOn = clinic?.modules?.referral === true;

  const [createdToday, dayPayments] = await Promise.all([getInvoicesCreatedOn(clinicId, day), getPaymentsOn(clinicId, day)]);
  const knownIds = new Set(createdToday.map((i) => idStr(i._id)));
  const touched = [...new Set(dayPayments.map((p) => idStr(p.invoiceId)))].filter((id) => !knownIds.has(id));
  const touchedInvoices = touched.length ? await getInvoicesByIds(clinicId, touched) : [];
  const invoices = [...createdToday, ...touchedInvoices];
  const invoiceIds = invoices.map((i) => idStr(i._id));

  const cs = scoped(Commission, clinicId);
  const [payments, commissions, closings, payouts, settings] = await Promise.all([
    getPaymentsForInvoices(clinicId, invoiceIds),
    referralOn && invoiceIds.length ? cs.find({ invoiceId: { $in: invoiceIds } }).lean() : Promise.resolve([]),
    scoped(CashClosing, clinicId).find({ date: day }).lean(),
    referralOn ? scoped(CommissionPayout, clinicId).find({ date: day }).lean() : Promise.resolve([]),
    getCommissionSettings(clinicId),
  ]);
  const payoutIds = payouts.map((p) => p._id);
  const payoutCommissions = payoutIds.length ? await cs.find({ payoutId: { $in: payoutIds } }).lean() : [];

  const result = runChecks({
    invoices, payments, dayPayments, discountInvoices: createdToday,
    commissions, payoutCommissions, closings, payouts, settings, enabled: referralOn,
  });

  const rec = scoped(Reconciliation, clinicId);
  for (let attempt = 0; attempt < 2; attempt++) {
    const previous = await rec.findOne({ date: day }).lean();
    const state = nextReconciliationState(result, previous);
    try {
      await rec.updateOne(
        { date: day },
        { $set: { checks: result.checks, ...state, ranAt: new Date(), ranByName: ctx.user?.name ?? "system", source } , $setOnInsert: { createdBy: ctx.user?.id } },
        { upsert: true }
      );
      break;
    } catch (err) {
      if (!isDuplicateKey(err) || attempt === 1) throw err; // একযোগী প্রথম-তৈরি: আবার চেষ্টা
    }
  }
  const saved = await rec.findOne({ date: day }).lean();
  await writeAudit(ctx, {
    action: "reconciliation.run", entity: "reconciliation", entityId: saved._id,
    after: { date: day, status: saved.status, failed: saved.checks.filter((c) => !c.ok).map((c) => c.name) }, note: source,
  });
  return saved;
}

export async function listReconciliations(clinicId, limit = 30) {
  await connectDB();
  return scoped(Reconciliation, clinicId).find({}).sort({ date: -1 }).limit(limit).lean();
}

/** অমিলে আবশ্যক কারণ লেখা → status = resolved (অমিল থেকেই যায়, কিন্তু স্বীকৃত) */
export async function saveReconciliationReason(ctx, id, reasonInput) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) throw notFound("reconciliation_not_found");
  const v = validateReason(reasonInput);
  if (!v.ok) throw badRequest("reason_required", v.message);
  const rec = scoped(Reconciliation, ctx.clinicId);
  const before = await rec.findById(id).lean();
  if (!before) throw notFound("reconciliation_not_found");
  if (before.status === "ok") throw conflict("no_mismatch", "এই দিনে কোনো অমিল নেই");
  const after = await rec
    .findOneAndUpdate({ _id: id, status: { $in: ["mismatch", "resolved"] } }, { $set: { status: "resolved", reason: v.reason, reasonBy: ctx.user?.name ?? "", reasonAt: new Date() } }, { new: true })
    .lean();
  await writeAudit(ctx, { action: "reconciliation.reason", entity: "reconciliation", entityId: id, before: { status: before.status, reason: before.reason }, after: { status: after.status, reason: after.reason }, note: v.reason });
  return after;
}
