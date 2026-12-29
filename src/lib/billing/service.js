// বিলিং সার্ভিস (সার্ভার)। ctx = requireClinicContext() এর ফলাফল।
//
// লেখার কৌশল (ডকুমেন্টেড সিদ্ধান্ত): MongoDB ট্রানজ্যাকশন নয় (standalone মংগো/replica-set ছাড়া চলে না, আর
// scoped() হেল্পার session ফরওয়ার্ড করে না)। তার বদলে:
//   ১) সব যাচাই ও হিসাব আগে (কোনো লেখা ছাড়া); ইনভয়েস নম্বর যতটা সম্ভব দেরিতে নেওয়া হয় (ফাঁক কমাতে)
//   ২) লেখা ক্রমানুযায়ী: ইনভয়েস → পেমেন্ট → paid/due আপডেট
//   ৩) প্রতি ইনভয়েসে ছোট মেয়াদি লক (opLockToken/opLockUntil): পেমেন্ট/রিফান্ড/বাতিল একসাথে এলে সিরিয়ালাইজ হয়,
//      তাই সমান্তরাল অতিরিক্ত-পেমেন্ট আটকায়। লকের ভেতরে paid সবসময় payments থেকে নতুন করে হিসাব হয়
//      (ক্র্যাশে অসংগতি হলে পরের অপারেশনেই সেরে যায়)
//   ৪) তৈরির মাঝপথে ব্যর্থ হলে ক্ষতিপূরণ: পেমেন্ট মুছে ইনভয়েস "বাতিল (সিস্টেম)" চিহ্নিত — নম্বরে ফাঁক
//      থাকে না, ডেটাও ঝুলে থাকে না। ইভেন্ট শুধু DB লেখা সফল হওয়ার পর।
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { badRequest, conflict, forbidden, notFound } from "../errors.js";
import { scoped } from "../db/scoped.js";
import { nextSequence } from "../db/counter.js";
import { isDuplicateKey } from "../db/errors.js";
import { emit } from "../events/index.js";
import { writeAudit } from "../audit.js";
import { hasPermission } from "../permissions.js";
import { todayDhaka } from "../opd/dates.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import Adjustment from "../models/Adjustment.js";
import Patient from "../models/Patient.js";
import Doctor from "../models/Doctor.js";
import Test from "../models/Test.js";
import TestPackage from "../models/TestPackage.js";
import Appointment from "../models/Appointment.js";
import { calcDue, calcInvoice, summarizePayments } from "./calc.js";
import {
  checkDiscountPolicy,
  checkPaymentShape,
  checkReason,
  planInitialPayments,
  planPayment,
  planRefund,
} from "./policy.js";
import { buildPackageItem, buildServiceItem, buildTestItem, buildVisitItem, collectRefIds, isValidItemQty } from "./items.js";
import { dhakaYear, formatInvoiceNo, invoiceCounterKey } from "./number.js";
import { serializeInvoice, serializePayment } from "./serialize.js";
import { getBillingSettings, getInvoiceTemplate } from "./settings.js";
import { findReferrer } from "./referrer.js";

const LOCK_MS = 15_000;
const LOCK_WAIT_MS = 8_000;
const MAX_ITEMS = 60;
const MAX_PAYMENT_LINES = 6;

const eventCtx = (ctx) => ({ clinicId: ctx.clinicId, clinic: ctx.clinic, user: ctx.user });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isId = (v) => mongoose.isValidObjectId(v);

/** মডিউল বন্ধ থাকলে কোনো সার্ভিস ফাংশনই চলবে না (রুট গার্ডের পাশাপাশি দ্বিতীয় স্তর) */
export function assertBillingEnabled(ctx) {
  if (!ctx?.clinicId) throw forbidden("no_clinic", "ক্লিনিক শনাক্ত হয়নি");
  if (ctx.clinic?.modules?.billing !== true) throw forbidden("module_disabled", 'Module "billing" এই ক্লিনিকে চালু নেই');
}

function cleanKey(k) {
  if (k === undefined || k === null || k === "") return undefined;
  const s = String(k).trim();
  if (!/^[A-Za-z0-9_.:-]{8,80}$/.test(s)) throw badRequest("invalid_idempotency_key", "idempotencyKey ঠিক নয়");
  return s;
}

function failToError(res) {
  if (res.code === "discount_not_allowed") return forbidden(res.code, res.message);
  return badRequest(res.code, res.message);
}

// ---------------------------------------------------------------------------------------------
// প্রতি-ইনভয়েস লক
// ---------------------------------------------------------------------------------------------

async function acquireLock(ctx, invoiceId, token) {
  const inv = scoped(Invoice, ctx.clinicId);
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    const now = new Date();
    const doc = await inv
      .findOneAndUpdate(
        { _id: invoiceId, $or: [{ opLockUntil: null }, { opLockUntil: { $lt: now } }] },
        { $set: { opLockToken: token, opLockUntil: new Date(now.getTime() + LOCK_MS) } },
        { new: true }
      )
      .lean();
    if (doc) return doc;
    if (!(await inv.countDocuments({ _id: invoiceId }))) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");
    if (Date.now() > deadline) {
      throw conflict("invoice_busy", "ইনভয়েসটি এখন অন্য কাজে ব্যস্ত, একটু পরে আবার চেষ্টা করুন");
    }
    await sleep(30 + Math.floor(Math.random() * 70));
  }
}

async function releaseLock(ctx, invoiceId, token) {
  try {
    await scoped(Invoice, ctx.clinicId).updateOne(
      { _id: invoiceId, opLockToken: token },
      { $set: { opLockUntil: null }, $unset: { opLockToken: 1 } }
    );
  } catch (err) {
    console.error("[billing] লক ছাড়া যায়নি (মেয়াদ শেষে নিজেই ছাড়বে):", err);
  }
}

async function withInvoiceLock(ctx, invoiceId, fn) {
  if (!isId(invoiceId)) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");
  const token = randomUUID();
  const locked = await acquireLock(ctx, invoiceId, token);
  try {
    return await fn(locked, token);
  } finally {
    await releaseLock(ctx, invoiceId, token);
  }
}

async function readPayments(ctx, invoiceId) {
  return scoped(Payment, ctx.clinicId).find({ invoiceId }).sort({ createdAt: 1, _id: 1 }).lean();
}

/** লকের ভেতরে: paid/due সেট (লক ধরে রাখা টোকেন মিললে তবেই) */
async function setTotals(ctx, invoiceId, token, fields) {
  const updated = await scoped(Invoice, ctx.clinicId)
    .findOneAndUpdate({ _id: invoiceId, opLockToken: token }, { $set: fields }, { new: true })
    .lean();
  if (!updated) throw conflict("invoice_lock_lost", "ইনভয়েস হালনাগাদ করা যায়নি, পাতা রিফ্রেশ করে আবার চেষ্টা করুন");
  return updated;
}

// ---------------------------------------------------------------------------------------------
// আইটেম নির্ধারণ (দাম DB থেকে)
// ---------------------------------------------------------------------------------------------

async function resolveItems(ctx, inputItems, appointment) {
  const { clinicId } = ctx;
  if (!Array.isArray(inputItems) || inputItems.length === 0) throw badRequest("no_items", "কমপক্ষে একটি আইটেম দিন");
  if (inputItems.length > MAX_ITEMS) throw badRequest("too_many_items", `একটি ইনভয়েসে সর্বোচ্চ ${MAX_ITEMS}টি আইটেম`);

  for (const it of inputItems) {
    if (!["test", "package", "visit", "service"].includes(it?.type)) throw badRequest("invalid_item", "আইটেমের ধরন ঠিক নয়");
    if (it.type !== "service" && !isId(it.refId)) throw badRequest("invalid_item", "আইটেম বাছাই ঠিক নয়");
    if (it.qty !== undefined && it.qty !== null && !isValidItemQty(it.qty)) throw badRequest("invalid_qty", "সংখ্যা ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে");
  }

  const ids = collectRefIds(inputItems);
  const [tests, packages, doctors] = await Promise.all([
    ids.test.length ? scoped(Test, clinicId).find({ _id: { $in: ids.test } }).lean() : [],
    ids.package.length ? scoped(TestPackage, clinicId).find({ _id: { $in: ids.package } }).lean() : [],
    ids.visit.length ? scoped(Doctor, clinicId).find({ _id: { $in: ids.visit } }).select("-photo").lean() : [],
  ]);
  const testById = new Map(tests.map((t) => [String(t._id), t]));
  const pkgById = new Map(packages.map((p) => [String(p._id), p]));
  const docById = new Map(doctors.map((d) => [String(d._id), d]));

  // প্যাকেজের ভেতরের টেস্ট
  const innerIds = [...new Set(packages.flatMap((p) => (p.testIds || []).map(String)))].filter((id) => !testById.has(id));
  const inner = innerIds.length ? await scoped(Test, clinicId).find({ _id: { $in: innerIds } }).lean() : [];
  const allTests = [...tests, ...inner];

  return inputItems.map((it) => {
    const qty = it.qty;
    switch (it.type) {
      case "test": {
        const t = testById.get(String(it.refId));
        if (!t) throw badRequest("test_not_found", "টেস্ট পাওয়া যায়নি");
        if (!t.active) throw badRequest("test_inactive", `"${t.name}" টেস্টটি নিষ্ক্রিয়, বিল করা যাবে না`);
        return buildTestItem(t, qty);
      }
      case "package": {
        const p = pkgById.get(String(it.refId));
        if (!p) throw badRequest("package_not_found", "প্যাকেজ পাওয়া যায়নি");
        if (!p.active) throw badRequest("package_inactive", `"${p.name}" প্যাকেজটি নিষ্ক্রিয়, বিল করা যাবে না`);
        return buildPackageItem(p, allTests, qty);
      }
      case "visit": {
        const d = docById.get(String(it.refId));
        if (!d) throw badRequest("doctor_not_found", "ডাক্তার পাওয়া যায়নি");
        if (!d.active) throw badRequest("doctor_inactive", `ডাঃ ${d.name} নিষ্ক্রিয়`);
        const useBooked = appointment && String(appointment.doctorId) === String(d._id);
        return buildVisitItem(d, useBooked ? appointment.fee || 0 : d.visitFee || 0);
      }
      default: {
        const name = String(it.name ?? "").trim();
        if (!name) throw badRequest("invalid_item", "সেবার নাম দিন");
        if (!Number.isSafeInteger(it.unitPrice) || it.unitPrice < 0) throw badRequest("invalid_item", "সেবার দাম ঠিক নয়");
        return buildServiceItem({ name: name.slice(0, 200), unitPrice: it.unitPrice, qty, refId: it.refId });
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------
// createInvoice
// ---------------------------------------------------------------------------------------------

export async function createInvoice(ctx, input) {
  assertBillingEnabled(ctx);
  const { clinicId, user, role } = ctx;
  const invoices = scoped(Invoice, clinicId);
  const idemKey = cleanKey(input.idempotencyKey);

  if (idemKey) {
    const existing = await invoices.findOne({ idempotencyKey: idemKey }).lean();
    if (existing) return serializeInvoice(existing);
  }

  // রোগী
  if (!isId(input.patientId)) throw badRequest("invalid_patient", "রোগী বাছুন");
  const patient = await scoped(Patient, clinicId).findById(input.patientId).lean();
  if (!patient) throw notFound("patient_not_found", "রোগী পাওয়া যায়নি");

  // সিরিয়াল (ঐচ্ছিক): শুধু সংযোগ; সিরিয়ালের অবস্থা বদলানো হয় না
  let appointment = null;
  if (input.appointmentId) {
    if (!isId(input.appointmentId)) throw badRequest("invalid_appointment", "সিরিয়াল ঠিক নয়");
    appointment = await scoped(Appointment, clinicId).findById(input.appointmentId).lean();
    if (!appointment) throw notFound("appointment_not_found", "সিরিয়াল পাওয়া যায়নি");
    if (String(appointment.patientId) !== String(patient._id)) {
      throw badRequest("appointment_patient_mismatch", "এই সিরিয়াল অন্য রোগীর");
    }
    if (appointment.status === "cancelled") throw badRequest("appointment_cancelled", "বাতিল সিরিয়ালে ইনভয়েস করা যায় না");
  }

  const items = await resolveItems(ctx, input.items, appointment);

  if (appointment && items.some((i) => i.type === "visit")) {
    const dup = await invoices.findOne({ appointmentId: appointment._id, status: "active", "items.type": "visit" }).lean();
    if (dup) throw conflict("visit_already_billed", `এই সিরিয়ালের ভিজিট ফি আগেই ইনভয়েস ${dup.invoiceNo} এ নেওয়া হয়েছে`);
  }

  // ডিসকাউন্ট নীতি
  const settings = await getBillingSettings(clinicId);
  const percent = input.discountPercent ?? 0;
  const policy = checkDiscountPolicy({
    percent,
    role,
    canDiscount: hasPermission(role, "billing.discount"),
    discountDoctorId: input.discountDoctorId,
    settings,
  });
  if (!policy.ok) throw failToError(policy);

  let discountDoctor = null;
  if (policy.percent > 0 && input.discountDoctorId) {
    if (!isId(input.discountDoctorId)) throw badRequest("discount_doctor_invalid", "ডিসকাউন্টের ডাক্তার ঠিক নয়");
    const d = await scoped(Doctor, clinicId).findById(input.discountDoctorId).select("name active").lean();
    if (!d || !d.active) throw badRequest("discount_doctor_invalid", "ডিসকাউন্টের ডাক্তার পাওয়া যায়নি বা নিষ্ক্রিয়");
    discountDoctor = d;
  }

  // হিসাব
  let calc;
  try {
    calc = calcInvoice({ items, discountPercent: policy.percent, taxPercent: Number(ctx.clinic?.settings?.taxPercent) || 0 });
  } catch (err) {
    if (err instanceof RangeError) throw badRequest("invalid_amount", err.message);
    throw err;
  }

  // জমার লাইন
  const lines = Array.isArray(input.payments) ? input.payments : [];
  if (lines.length > MAX_PAYMENT_LINES) throw badRequest("too_many_payments", `সর্বোচ্চ ${MAX_PAYMENT_LINES}টি পেমেন্ট লাইন`);
  const payPlan = planInitialPayments({ total: calc.total, lines });
  if (!payPlan.ok) throw badRequest(payPlan.code, payPlan.message);

  // রেফারার
  let referrer = null;
  if (input.referrerId) {
    if (ctx.clinic?.modules?.referral !== true) throw badRequest("referral_disabled", "রেফারেল মডিউল চালু নেই");
    referrer = await findReferrer(clinicId, input.referrerId);
  }

  const template = await getInvoiceTemplate(clinicId);

  // ---- এখান থেকে লেখা শুরু ----
  const year = dhakaYear();
  const seq = await nextSequence(clinicId, invoiceCounterKey(year));
  const invoiceNo = formatInvoiceNo(ctx.clinic?.settings?.invoicePrefix, year, seq);
  const date = todayDhaka();
  const token = randomUUID();

  let doc;
  try {
    doc = await invoices.create({
      invoiceNo,
      invoiceSeq: seq,
      date,
      patientId: patient._id,
      patient: {
        patientNo: patient.patientNo,
        name: patient.name,
        age: patient.age,
        ageUnit: patient.ageUnit,
        gender: patient.gender,
        phone: patient.phone || "",
      },
      appointmentId: appointment ? appointment._id : null,
      items: calc.lines.map((l) => ({
        type: l.type,
        refId: l.refId || undefined,
        code: l.code || "",
        name: l.name,
        doctorName: l.doctorName,
        qty: l.qty,
        unitPrice: l.unitPrice,
        amount: l.amount,
        tests: (l.tests || []).map((t) => ({ testId: t.testId, code: t.code, name: t.name })),
      })),
      subtotal: calc.subtotal,
      discount: {
        percent: calc.discountPercent,
        amount: calc.discountAmount,
        doctorId: discountDoctor ? discountDoctor._id : null,
        doctorName: discountDoctor ? discountDoctor.name : "",
        reason: String(input.discountReason ?? "").trim().slice(0, 300),
        approvedBy: policy.needsApproval ? String(user.id) : null,
        approvedByName: policy.needsApproval ? user.name || "" : "",
      },
      tax: { percent: calc.taxPercent, amount: calc.taxAmount },
      total: calc.total,
      paid: 0,
      due: calc.total,
      referrer,
      status: "active",
      locked: true,
      templateVersion: template.version,
      printCount: 0,
      note: String(input.note ?? "").trim().slice(0, 500),
      createdBy: user.id,
      createdByName: user.name,
      idempotencyKey: idemKey,
      opLockToken: token,
      opLockUntil: new Date(Date.now() + LOCK_MS),
    });
  } catch (err) {
    if (isDuplicateKey(err) && idemKey) {
      const existing = await invoices.findOne({ idempotencyKey: idemKey }).lean();
      if (existing) return serializeInvoice(existing);
    }
    throw err;
  }

  // পেমেন্ট ও চূড়ান্ত paid/due
  let finalDoc;
  const createdPayments = [];
  try {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const p = await scoped(Payment, clinicId).create({
        invoiceId: doc._id,
        type: "payment",
        amount: l.amount,
        method: l.method,
        txnRef: String(l.txnRef ?? "").trim().slice(0, 100),
        receivedBy: user.id,
        receivedByName: user.name,
        date,
        idempotencyKey: `create-${i}`,
      });
      createdPayments.push(p.toObject());
    }
    const { paid } = summarizePayments(createdPayments);
    finalDoc = await invoices
      .findOneAndUpdate(
        { _id: doc._id, opLockToken: token },
        { $set: { paid, due: calcDue(calc.total, paid), opLockUntil: null }, $unset: { opLockToken: 1 } },
        { new: true }
      )
      .lean();
    if (!finalDoc) throw conflict("invoice_lock_lost", "ইনভয়েস তৈরি সম্পন্ন করা যায়নি");
  } catch (err) {
    await compensateFailedCreate(ctx, doc, err);
    throw err;
  }

  const invoice = serializeInvoice(finalDoc);
  await writeAudit(ctx, {
    action: "invoice.create",
    entity: "invoice",
    entityId: invoice.id,
    after: {
      invoiceNo,
      total: invoice.total,
      paid: invoice.paid,
      discount: invoice.discount,
      referrer: invoice.referrer,
      templateVersion: invoice.templateVersion,
    },
    note: policy.needsApproval ? `সীমার ওপরে ডিসকাউন্ট ${policy.percent}%, অনুমোদন: ${user.name || user.id}` : undefined,
  });

  await emit("invoice.created", { ctx: eventCtx(ctx), invoice });
  for (let i = 0; i < createdPayments.length; i++) {
    await writeAudit(ctx, {
      action: "payment.receive",
      entity: "invoice",
      entityId: invoice.id,
      after: { amount: createdPayments[i].amount, method: createdPayments[i].method },
      note: "ইনভয়েস তৈরির সময়",
    });
    await emit("payment.received", { ctx: eventCtx(ctx), invoice, payment: serializePayment(createdPayments[i]) });
  }
  return invoice;
}

async function compensateFailedCreate(ctx, doc, cause) {
  const reason = "সিস্টেম ত্রুটি: ইনভয়েস তৈরি সম্পন্ন হয়নি (স্বয়ংক্রিয় বাতিল)";
  try {
    await scoped(Payment, ctx.clinicId).deleteMany({ invoiceId: doc._id });
    await scoped(Invoice, ctx.clinicId).updateOne(
      { _id: doc._id },
      {
        $set: {
          status: "cancelled",
          paid: 0,
          due: 0,
          cancelledAt: new Date(),
          cancelReason: reason,
          cancelledBy: "system",
          cancelledByName: "system",
          opLockUntil: null,
        },
        $unset: { opLockToken: 1 },
      }
    );
    await scoped(Adjustment, ctx.clinicId).create({
      invoiceId: doc._id,
      type: "cancel",
      amount: doc.total,
      reason,
      by: "system",
      byName: "system",
    });
    await writeAudit(ctx, {
      action: "invoice.create_failed",
      entity: "invoice",
      entityId: doc._id,
      after: { invoiceNo: doc.invoiceNo },
      note: String(cause?.message || cause).slice(0, 300),
    });
  } catch (err) {
    console.error("[billing] ক্ষতিপূরণ ব্যর্থ, ইনভয়েস হাতে দেখুন:", String(doc._id), err);
  }
}

// ---------------------------------------------------------------------------------------------
// addPayment (বাকি আদায়)
// ---------------------------------------------------------------------------------------------

export async function addPayment(ctx, invoiceId, input) {
  assertBillingEnabled(ctx);
  const { clinicId, user } = ctx;
  const amount = input?.amount;
  const method = input?.method;
  const shape = checkPaymentShape({ amount, method });
  if (!shape.ok) throw badRequest(shape.code, shape.message);
  const idemKey = cleanKey(input.idempotencyKey);

  const result = await withInvoiceLock(ctx, invoiceId, async (locked, token) => {
    if (locked.status !== "active") throw conflict("invoice_cancelled", "বাতিল ইনভয়েসে টাকা নেওয়া যায় না");

    if (idemKey) {
      const prev = await scoped(Payment, clinicId).findOne({ invoiceId, idempotencyKey: idemKey }).lean();
      if (prev) {
        if (prev.amount !== amount || prev.method !== method) {
          throw conflict("idempotency_mismatch", "এই idempotencyKey আগে অন্য পেমেন্টে ব্যবহার হয়েছে");
        }
        return { replayed: true, invoice: locked, payment: prev };
      }
    }

    const { paid } = summarizePayments(await readPayments(ctx, invoiceId));
    const plan = planPayment({ total: locked.total, paid, amount });
    if (!plan.ok) throw badRequest(plan.code, plan.message);

    const payment = await scoped(Payment, clinicId).create({
      invoiceId,
      type: "payment",
      amount,
      method,
      txnRef: String(input.txnRef ?? "").trim().slice(0, 100),
      note: String(input.note ?? "").trim().slice(0, 300),
      receivedBy: user.id,
      receivedByName: user.name,
      date: todayDhaka(),
      idempotencyKey: idemKey,
    });
    try {
      const updated = await setTotals(ctx, invoiceId, token, { paid: plan.newPaid, due: plan.newDue });
      return { replayed: false, invoice: updated, payment: payment.toObject() };
    } catch (err) {
      await scoped(Payment, clinicId).deleteOne({ _id: payment._id }).catch(() => {});
      throw err;
    }
  });

  const invoice = serializeInvoice(result.invoice);
  const payment = serializePayment(result.payment);
  if (!result.replayed) {
    await writeAudit(ctx, {
      action: "payment.receive",
      entity: "invoice",
      entityId: invoice.id,
      before: { paid: invoice.paid - amount },
      after: { paid: invoice.paid, due: invoice.due, amount, method },
    });
    await emit("payment.received", { ctx: eventCtx(ctx), invoice, payment });
  }
  return { invoice, payment };
}

// ---------------------------------------------------------------------------------------------
// refundPayment
// ---------------------------------------------------------------------------------------------

export async function refundPayment(ctx, invoiceId, input) {
  assertBillingEnabled(ctx);
  const { clinicId, user } = ctx;
  const amount = input?.amount;
  const method = input?.method;
  const shape = checkPaymentShape({ amount, method });
  if (!shape.ok) throw badRequest(shape.code, shape.message);
  const reasonCheck = checkReason(input?.reason);
  if (!reasonCheck.ok) throw badRequest(reasonCheck.code, reasonCheck.message);

  const result = await withInvoiceLock(ctx, invoiceId, async (locked, token) => {
    if (locked.status !== "active") throw conflict("invoice_cancelled", "বাতিল ইনভয়েসে রিফান্ড হয় না");

    const { paid } = summarizePayments(await readPayments(ctx, invoiceId));
    const plan = planRefund({ total: locked.total, paid, amount });
    if (!plan.ok) throw badRequest(plan.code, plan.message);

    const payment = await scoped(Payment, clinicId).create({
      invoiceId,
      type: "refund",
      amount,
      method,
      note: reasonCheck.reason,
      receivedBy: user.id,
      receivedByName: user.name,
      date: todayDhaka(),
    });
    try {
      const updated = await setTotals(ctx, invoiceId, token, { paid: plan.newPaid, due: plan.newDue });
      await scoped(Adjustment, clinicId).create({
        invoiceId,
        type: "refund",
        amount,
        reason: reasonCheck.reason,
        by: user.id,
        byName: user.name,
      });
      return { invoice: updated, payment: payment.toObject(), before: paid };
    } catch (err) {
      await scoped(Payment, clinicId).deleteOne({ _id: payment._id }).catch(() => {});
      throw err;
    }
  });

  const invoice = serializeInvoice(result.invoice);
  const payment = serializePayment(result.payment);
  await writeAudit(ctx, {
    action: "payment.refund",
    entity: "invoice",
    entityId: invoice.id,
    before: { paid: result.before },
    after: { paid: invoice.paid, due: invoice.due, amount, method },
    note: reasonCheck.reason,
  });
  await emit("payment.refunded", { ctx: eventCtx(ctx), invoice, payment });
  return { invoice, payment };
}

// ---------------------------------------------------------------------------------------------
// cancelInvoice
// ---------------------------------------------------------------------------------------------

export async function cancelInvoice(ctx, invoiceId, reason) {
  assertBillingEnabled(ctx);
  const { clinicId, user } = ctx;
  const reasonCheck = checkReason(reason);
  if (!reasonCheck.ok) throw badRequest(reasonCheck.code, reasonCheck.message);

  const result = await withInvoiceLock(ctx, invoiceId, async (locked, token) => {
    if (locked.status !== "active") throw conflict("already_cancelled", "ইনভয়েস আগেই বাতিল হয়েছে");

    const { paid } = summarizePayments(await readPayments(ctx, invoiceId));
    if (paid > 0) {
      throw conflict("cancel_has_payments", "এই ইনভয়েসে টাকা জমা আছে। আগে রিফান্ড করে পুরো টাকা ফেরত দিন, তারপর বাতিল করুন।");
    }

    const updated = await setTotals(ctx, invoiceId, token, {
      status: "cancelled",
      paid: 0,
      due: 0,
      cancelledAt: new Date(),
      cancelReason: reasonCheck.reason,
      cancelledBy: String(user.id),
      cancelledByName: user.name || "",
    });
    await scoped(Adjustment, clinicId).create({
      invoiceId,
      type: "cancel",
      amount: locked.total,
      reason: reasonCheck.reason,
      by: user.id,
      byName: user.name,
    });
    return { invoice: updated, before: { status: locked.status, due: locked.due } };
  });

  const invoice = serializeInvoice(result.invoice);
  await writeAudit(ctx, {
    action: "invoice.cancel",
    entity: "invoice",
    entityId: invoice.id,
    before: result.before,
    after: { status: "cancelled", due: 0 },
    note: reasonCheck.reason,
  });
  await emit("invoice.cancelled", { ctx: eventCtx(ctx), invoice, reason: reasonCheck.reason });
  return invoice;
}

// ---------------------------------------------------------------------------------------------
// পুনর্মিলন (অসংগতি মেরামত): payments থেকে paid/due নতুন করে বসায়
// ---------------------------------------------------------------------------------------------

export async function reconcileInvoice(ctx, invoiceId) {
  assertBillingEnabled(ctx);
  return withInvoiceLock(ctx, invoiceId, async (locked, token) => {
    const { paid } = summarizePayments(await readPayments(ctx, invoiceId));
    const due = locked.status === "cancelled" ? 0 : calcDue(locked.total, paid);
    const changed = locked.paid !== paid || locked.due !== due;
    const invoice = changed ? await setTotals(ctx, invoiceId, token, { paid, due }) : locked;
    if (changed) {
      await writeAudit(ctx, {
        action: "invoice.reconcile",
        entity: "invoice",
        entityId: invoiceId,
        before: { paid: locked.paid, due: locked.due },
        after: { paid, due },
      });
    }
    return { changed, invoice: serializeInvoice(invoice) };
  });
}
