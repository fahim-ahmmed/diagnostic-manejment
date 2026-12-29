// ইভেন্ট হ্যান্ডলার (contract section 6): invoice.created / invoice.cancelled / payment.refunded।
// নিয়ম: কখনো throw করে না (ভেতরে ধরে লগ করে), idempotent, মডিউল বন্ধ থাকলে কিছুই করে না।
import mongoose from "mongoose";
import { on } from "../events/index.js";
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import { isDuplicateKey } from "../db/errors.js";
import Clinic from "../models/Clinic.js";
import Commission from "../models/Commission.js";
import Referrer from "../models/Referrer.js";
import Test from "../models/Test.js";
import { buildCommissionRecord, normalizeInvoice, planCancel, planRefund } from "./lifecycle.js";
import { getCommissionSettings } from "./service.js";

async function referralEnabled(ctx) {
  if (!ctx?.clinicId) return false;
  if (ctx.clinic?.modules && typeof ctx.clinic.modules === "object") return ctx.clinic.modules.referral === true;
  await connectDB();
  const c = await Clinic.findById(ctx.clinicId).select("modules").lean();
  return c?.modules?.referral === true;
}

/** পরিকল্পনা (lifecycle.js) কে শর্তসাপেক্ষ আপডেটে রূপ দেয়; আবার চালালে কিছু বদলায় না */
async function applyPlan(cs, commission, plan) {
  if (!plan || plan.kind === "none" || plan.kind === "noop") return false;

  const update = {};
  if (plan.set) update.$set = plan.set;
  const push = {};
  if (plan.pushRefund) push.refunds = plan.pushRefund;
  if (plan.pushRecovery) push.recoveries = plan.pushRecovery;
  if (Object.keys(push).length) update.$push = push;

  let applied = false;
  if (Object.keys(update).length) {
    const filter = { _id: commission._id, status: plan.expectStatus };
    if (plan.pushRefund) filter["refunds.paymentId"] = { $ne: plan.pushRefund.paymentId };
    const res = await cs.updateOne(filter, update);
    applied = res.modifiedCount === 1;
  }
  if (plan.voidPendingRecoveries && (applied || plan.kind === "record")) {
    // $push এর সাথে একই পাথে বিরোধ এড়াতে আলাদা আপডেট
    await cs.updateOne(
      { _id: commission._id },
      { $set: { "recoveries.$[r].status": "void" } },
      { arrayFilters: [{ "r.kind": "discount_doctor", "r.status": "pending" }] }
    );
  }
  return applied;
}

export async function handleInvoiceCreated(payload) {
  try {
    const ctx = payload?.ctx;
    if (!(await referralEnabled(ctx))) return;
    const inv = normalizeInvoice(payload?.invoice);
    if (!inv?.id || !inv.referrer || inv.status === "cancelled") return;
    if (!mongoose.isValidObjectId(inv.id) || !mongoose.isValidObjectId(inv.referrer.referrerId)) return;

    await connectDB();
    const cs = scoped(Commission, ctx.clinicId);
    if (await cs.findOne({ invoiceId: inv.id }).select("_id").lean()) return; // idempotent

    const referrer = await scoped(Referrer, ctx.clinicId).findById(inv.referrer.referrerId).lean();
    if (!referrer) {
      console.error("[referral] রেফারার পাওয়া যায়নি, কমিশন তৈরি হয়নি:", inv.invoiceNo, inv.referrer.referrerId);
      return;
    }
    const testIds = [...new Set(inv.items.filter((i) => i.type === "test" && i.refId).map((i) => String(i.refId)))].filter((x) => mongoose.isValidObjectId(x));
    const tests = testIds.length ? await scoped(Test, ctx.clinicId).find({ _id: { $in: testIds } }).select("category").lean() : [];
    const categoryByRefId = Object.fromEntries(tests.map((t) => [String(t._id), t.category]));

    const settings = await getCommissionSettings(ctx.clinicId);
    const built = buildCommissionRecord({ invoice: payload.invoice, referrer, settings, categoryByRefId });
    if (!built.ok) return;
    try {
      await cs.create({ ...built.doc, createdBy: ctx.user?.id });
    } catch (err) {
      if (!isDuplicateKey(err)) throw err; // একযোগী দ্বিতীয় ইভেন্ট: ঠিক আছে
    }
  } catch (err) {
    console.error("[referral] invoice.created হ্যান্ডলার ব্যর্থ:", err);
  }
}

export async function handleInvoiceCancelled(payload) {
  try {
    const ctx = payload?.ctx;
    if (!(await referralEnabled(ctx))) return;
    const inv = normalizeInvoice(payload?.invoice);
    if (!inv?.id || !mongoose.isValidObjectId(inv.id)) return;
    await connectDB();
    const cs = scoped(Commission, ctx.clinicId);
    const c = await cs.findOne({ invoiceId: inv.id }).lean();
    if (!c) return;
    await applyPlan(cs, c, planCancel(c, { reason: payload.reason ? `ইনভয়েস বাতিল: ${payload.reason}` : "ইনভয়েস বাতিল" }));
  } catch (err) {
    console.error("[referral] invoice.cancelled হ্যান্ডলার ব্যর্থ:", err);
  }
}

export async function handlePaymentRefunded(payload) {
  try {
    const ctx = payload?.ctx;
    if (!(await referralEnabled(ctx))) return;
    const inv = normalizeInvoice(payload?.invoice);
    if (!inv?.id || !mongoose.isValidObjectId(inv.id)) return;
    await connectDB();
    const cs = scoped(Commission, ctx.clinicId);
    const c = await cs.findOne({ invoiceId: inv.id }).lean();
    if (!c) return;
    await applyPlan(cs, c, planRefund(c, { invoice: payload.invoice, payment: payload.payment }));
  } catch (err) {
    console.error("[referral] payment.refunded হ্যান্ডলার ব্যর্থ:", err);
  }
}

on("invoice.created", handleInvoiceCreated);
on("invoice.cancelled", handleInvoiceCancelled);
on("payment.refunded", handlePaymentRefunded);
