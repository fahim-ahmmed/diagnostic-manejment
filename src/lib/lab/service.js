import crypto from "node:crypto";
import { badRequest, conflict, forbidden, notFound } from "../errors.js";
import { isDuplicateKey } from "../db/errors.js";
import { scoped } from "../db/scoped.js";
import { nextSequence } from "../db/counter.js";
import { emit } from "../events/index.js";
import { writeAudit } from "../audit.js";
import { serializeDoc } from "../serialize.js";
import LabOrder from "../models/LabOrder.js";
import LabReportVersion from "../models/LabReportVersion.js";
import TestTemplate from "../models/TestTemplate.js";
import Test from "../models/Test.js";
import Patient from "../models/Patient.js";
import { todayDhaka } from "../opd/dates.js";
import { canEnterResults, canTransition } from "./status.js";
import { evaluateResults, missingRequired } from "./ranges.js";
import { formatSampleBarcode } from "./sample.js";
import { generateVerifyCode } from "./verify.js";
import { getLabSettings } from "./settings.js";
import { loadInvoice } from "./invoice-access.js";

const eventCtx = (ctx) => ({ clinicId: ctx.clinicId, clinic: ctx.clinic, user: ctx.user });
const DEFAULT_PARAMS = [{ key: "result", name: "ফলাফল", unit: "", type: "text", options: [], refRanges: [], optional: false }];

export function orderView(doc) {
  if (!doc) return null;
  const o = serializeDoc(doc);
  return {
    ...o,
    patientId: String(doc.patientId),
    testId: String(doc.testId),
    invoiceId: doc.invoiceId ? String(doc.invoiceId) : "",
  };
}

/** টেস্টের টেমপ্লেটের প্যারামিটার; না থাকলে একটা সাধারণ "ফলাফল" টেক্সট ঘর */
export async function getParametersForTest(clinicId, testId) {
  const tpl = await scoped(TestTemplate, clinicId).findOne({ testId }).lean();
  const params = tpl?.parameters?.length ? tpl.parameters : null;
  return { parameters: params ?? DEFAULT_PARAMS, hasTemplate: !!params, templateNote: tpl?.note || "" };
}

async function newSampleBarcode(clinicId) {
  const year = todayDhaka().slice(0, 4);
  const seq = await nextSequence(clinicId, `sample:${year}`);
  return formatSampleBarcode(year, seq);
}

async function patientSnapshot(clinicId, patientId, hint) {
  if (hint?.name && hint?.gender && hint?.age != null) {
    return { patientNo: hint.patientNo || "", name: hint.name, age: hint.age, ageUnit: hint.ageUnit || "year", gender: hint.gender, phone: hint.phone || "" };
  }
  const p = await scoped(Patient, clinicId).findById(patientId).lean();
  if (!p) throw notFound("patient_not_found", "রোগী পাওয়া যায়নি");
  return { patientNo: p.patientNo, name: p.name, age: p.age, ageUnit: p.ageUnit, gender: p.gender, phone: p.phone || "" };
}

/**
 * ইনভয়েসের প্রতিটা টেস্টের জন্য একটা LabOrder (প্যাকেজ আগেই ভেঙে items[].tests এ আছে)।
 * ইডেমপোটেন্ট: একই (ইনভয়েস, টেস্ট) দ্বিতীয়বার তৈরি হয় না।
 */
export async function createOrdersFromInvoice(clinicId, invoice) {
  const invoiceId = invoice.id ?? invoice._id;
  if (!invoiceId) return { created: 0, skipped: 0 };

  const tests = new Map();
  for (const item of invoice.items ?? []) {
    for (const t of item.tests ?? []) {
      if (t?.testId && !tests.has(String(t.testId))) tests.set(String(t.testId), t);
    }
  }
  if (!tests.size) return { created: 0, skipped: 0 };

  const patientId = invoice.patientId;
  const patient = await patientSnapshot(clinicId, patientId, invoice.patient);
  const orders = scoped(LabOrder, clinicId);
  let created = 0;
  let skipped = 0;

  for (const t of tests.values()) {
    const exists = await orders.findOne({ invoiceId, testId: t.testId }).select("_id").lean();
    if (exists) {
      skipped++;
      continue;
    }
    const sampleBarcode = await newSampleBarcode(clinicId);
    try {
      await orders.create({
        invoiceId,
        invoiceNo: invoice.invoiceNo || "",
        patientId,
        patient,
        testId: t.testId,
        testCode: t.code,
        testName: t.name,
        status: "ordered",
        sampleBarcode,
      });
      created++;
    } catch (err) {
      if (isDuplicateKey(err)) skipped++;
      else throw err;
    }
  }
  return { created, skipped };
}

/** অ্যাডমিন অ্যাকশন: ইনভয়েস থেকে অর্ডার আবার তৈরি (বাদ পড়াগুলো যোগ হয়) */
export async function rebuildOrdersForInvoice(ctx, invoiceId) {
  const invoice = await loadInvoice(ctx.clinicId, invoiceId);
  if (!invoice) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি (বিলিং মডিউল চালু ও ইনভয়েস আছে কি?)");
  if (invoice.status === "cancelled") throw conflict("invoice_cancelled", "বাতিল ইনভয়েসের জন্য অর্ডার তৈরি হবে না");
  const res = await createOrdersFromInvoice(ctx.clinicId, invoice);
  await writeAudit(ctx, { action: "lab.rebuild", entity: "invoice", entityId: invoiceId, after: res });
  return res;
}

/** ইনভয়েস ছাড়া হাতে অর্ডার (বাইরের নমুনা/বিলিং চালুর আগে) */
export async function createManualOrders(ctx, { patientId, testIds }) {
  const settings = await getLabSettings(ctx.clinicId);
  if (!settings.allowManualOrders) throw forbidden("manual_orders_disabled", "হাতে অর্ডার বন্ধ আছে। ইনভয়েস থেকে অর্ডার তৈরি হবে");

  const patient = await patientSnapshot(ctx.clinicId, patientId);
  const unique = [...new Set(testIds)];
  const tests = await scoped(Test, ctx.clinicId).find({ _id: { $in: unique }, active: true }).lean();
  if (tests.length !== unique.length) throw badRequest("invalid_tests", "কিছু টেস্ট পাওয়া যায়নি বা নিষ্ক্রিয়");

  const orders = scoped(LabOrder, ctx.clinicId);
  const created = [];
  for (const t of tests) {
    const sampleBarcode = await newSampleBarcode(ctx.clinicId);
    const doc = await orders.create({
      patientId,
      patient,
      testId: t._id,
      testCode: t.code,
      testName: t.name,
      status: "ordered",
      sampleBarcode,
      manual: true,
      createdBy: ctx.user.id,
    });
    created.push(orderView(doc.toObject()));
  }
  await writeAudit(ctx, { action: "lab.manual_order", entity: "patient", entityId: patientId, after: { tests: tests.map((t) => t.code) } });
  return created;
}

async function loadOrder(ctx, id) {
  const order = await scoped(LabOrder, ctx.clinicId).findById(id).lean();
  if (!order) throw notFound("lab_order_not_found", "ল্যাব অর্ডার পাওয়া যায়নি");
  return order;
}

async function move(ctx, order, to, extraSet = {}, extraPush = {}) {
  if (!canTransition(order.status, to)) {
    throw conflict("bad_transition", `"${order.status}" থেকে "${to}" করা যায় না`);
  }
  const update = { $set: { status: to, ...extraSet } };
  if (Object.keys(extraPush).length) update.$push = extraPush;
  const updated = await scoped(LabOrder, ctx.clinicId)
    .findOneAndUpdate({ _id: order._id, status: order.status }, update, { new: true })
    .lean();
  if (!updated) throw conflict("status_changed", "অন্য কেউ অবস্থা বদলে দিয়েছে, পাতা রিফ্রেশ করুন");
  return updated;
}

export async function collectSample(ctx, id) {
  const order = await loadOrder(ctx, id);
  const updated = await move(ctx, order, "sample_collected", {
    sampleCollectedAt: new Date(),
    sampleCollectedBy: ctx.user.id,
    sampleCollectedByName: ctx.user.name,
  });
  return orderView(updated);
}

export async function startProcessing(ctx, id) {
  const order = await loadOrder(ctx, id);
  return orderView(await move(ctx, order, "processing"));
}

/** খসড়া সংরক্ষণ (submit=false) অথবা অনুমোদনের জন্য জমা (submit=true) */
export async function saveResults(ctx, id, { values = {}, note = "", submit = false }) {
  const order = await loadOrder(ctx, id);
  if (!canEnterResults(order.status)) throw conflict("bad_status", "এই অবস্থায় ফলাফল লেখা যায় না");

  const { parameters } = await getParametersForTest(ctx.clinicId, order.testId);
  const { rows, errors, warnings, filled } = evaluateResults(parameters, values, order.patient || {});
  if (errors.length) throw badRequest("invalid_results", errors.join(" | "));
  if (submit) {
    if (filled === 0) throw badRequest("empty_results", "কোনো ফলাফল লেখা হয়নি");
    const missing = missingRequired(rows);
    if (missing.length) throw badRequest("missing_required", `এগুলো ফাঁকা আছে: ${missing.join(", ")}`);
  }

  const to = submit ? "result_entered" : order.status === "result_entered" ? "result_entered" : "processing";
  const set = {
    results: rows,
    resultNote: String(note || "").slice(0, 1000),
    enteredBy: ctx.user.id,
    enteredByName: ctx.user.name,
    enteredAt: new Date(),
  };

  let updated;
  if (to === order.status) {
    // একই অবস্থায় (প্রক্রিয়াধীন/অনুমোদনের অপেক্ষায়) থেকে শুধু মান বদল
    updated = await scoped(LabOrder, ctx.clinicId)
      .findOneAndUpdate({ _id: order._id, status: order.status }, { $set: set }, { new: true })
      .lean();
    if (!updated) throw conflict("status_changed", "অন্য কেউ অবস্থা বদলে দিয়েছে, পাতা রিফ্রেশ করুন");
  } else {
    updated = await move(ctx, order, to, set);
  }

  if (submit) {
    await writeAudit(ctx, { action: "lab.submit_results", entity: "labOrder", entityId: id, after: { rows: rows.length } });
  }
  return { order: orderView(updated), warnings };
}

/** অনুমোদন: অপরিবর্তনীয় LabReportVersion তৈরি; কারণসহ সংশোধন হলে নতুন সংস্করণ */
export async function approveOrder(ctx, id) {
  const order = await loadOrder(ctx, id);
  if (order.status !== "result_entered") throw conflict("bad_status", "ফলাফল জমা না দিলে অনুমোদন করা যায় না");

  const settings = await getLabSettings(ctx.clinicId);
  if (settings.requireSeparateApprover && order.enteredBy && order.enteredBy === ctx.user.id) {
    throw forbidden("separate_approver_required", "যিনি ফলাফল লিখেছেন তিনি নিজে অনুমোদন করতে পারবেন না");
  }

  const previous = order.currentVersion ?? 0;
  const version = previous + 1;
  const reason = version > 1 ? order.reopenReason || "" : "";
  if (version > 1 && !reason.trim()) throw badRequest("reason_required", "সংশোধনের কারণ পাওয়া যায়নি");

  const versions = scoped(LabReportVersion, ctx.clinicId);
  let created = null;
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    try {
      created = await versions.create({
        labOrderId: order._id,
        version,
        results: order.results,
        note: order.resultNote,
        approvedBy: ctx.user.id,
        approvedByName: ctx.user.name,
        approvedAt: new Date(),
        enteredByName: order.enteredByName,
        reason,
        verifyCode: generateVerifyCode((n) => crypto.randomInt(n)),
        snapshot: {
          patient: order.patient,
          testCode: order.testCode,
          testName: order.testName,
          invoiceNo: order.invoiceNo,
          sampleBarcode: order.sampleBarcode,
          sampleCollectedAt: order.sampleCollectedAt,
        },
        createdBy: ctx.user.id,
      });
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
      // হয় verifyCode মিলে গেছে (আবার চেষ্টা), নয়তো এই সংস্করণ আগেই আছে
      const existing = await versions.findOne({ labOrderId: order._id, version }).select("_id").lean();
      if (existing) throw conflict("already_approved", "এই সংস্করণ আগেই অনুমোদিত");
    }
  }
  if (!created) throw conflict("verify_code_failed", "যাচাই কোড তৈরি করা যায়নি, আবার চেষ্টা করুন");

  const updated = await scoped(LabOrder, ctx.clinicId)
    .findOneAndUpdate(
      { _id: order._id, status: "result_entered", currentVersion: previous },
      {
        $set: {
          status: "approved",
          currentVersion: version,
          approvedBy: ctx.user.id,
          approvedByName: ctx.user.name,
          approvedAt: new Date(),
          reopenReason: "",
        },
      },
      { new: true }
    )
    .lean();

  if (!updated) {
    await versions.deleteOne({ _id: created._id }); // ক্ষতিপূরণ: অর্ডার বদলে গেছে
    throw conflict("status_changed", "অন্য কেউ অবস্থা বদলে দিয়েছে, পাতা রিফ্রেশ করুন");
  }

  await writeAudit(ctx, { action: "lab.approve", entity: "labOrder", entityId: id, after: { version, reason } });
  await emit("lab.report_approved", { ctx: eventCtx(ctx), labOrder: orderView(updated), version: serializeDoc(created.toObject()) });
  return orderView(updated);
}

/** অনুমোদিত/দেওয়া রিপোর্ট সংশোধনের জন্য খোলা (কারণ বাধ্যতামূলক); আগের অনুমোদিত সংস্করণ অক্ষত থাকে */
export async function reopenOrder(ctx, id, reason) {
  const text = String(reason || "").trim();
  if (text.length < 3) throw badRequest("reason_required", "সংশোধনের কারণ লিখুন");
  const order = await loadOrder(ctx, id);
  const updated = await move(ctx, order, "result_entered", {
    reopenReason: text.slice(0, 300),
    reopenedAt: new Date(),
    reopenedByName: ctx.user.name,
  });
  await writeAudit(ctx, { action: "lab.reopen", entity: "labOrder", entityId: id, before: { status: order.status, version: order.currentVersion }, note: text });
  return orderView(updated);
}

/** রিপোর্ট হস্তান্তর লগ; প্রথমবারে অবস্থা "delivered" হয় */
export async function deliverOrder(ctx, id, { to = "", note = "" } = {}) {
  const order = await loadOrder(ctx, id);
  if (!(order.currentVersion > 0) || !["approved", "delivered"].includes(order.status)) {
    throw conflict("not_deliverable", "অনুমোদিত রিপোর্ট ছাড়া দেওয়া যায় না");
  }
  const entry = { at: new Date(), by: ctx.user.id, byName: ctx.user.name, to: String(to).slice(0, 100), note: String(note).slice(0, 200), version: order.currentVersion };

  let updated;
  if (order.status === "approved") {
    updated = await move(ctx, order, "delivered", {}, { deliveries: entry });
  } else {
    updated = await scoped(LabOrder, ctx.clinicId)
      .findOneAndUpdate({ _id: order._id, status: "delivered" }, { $push: { deliveries: entry } }, { new: true })
      .lean();
    if (!updated) throw conflict("status_changed", "অন্য কেউ অবস্থা বদলে দিয়েছে, পাতা রিফ্রেশ করুন");
  }
  await writeAudit(ctx, { action: "lab.deliver", entity: "labOrder", entityId: id, after: { to: entry.to, version: entry.version } });
  return orderView(updated);
}

/** সর্বশেষ অনুমোদিত সংস্করণ (অথবা নির্দিষ্ট সংস্করণ) */
export async function getReportVersion(clinicId, orderId, version) {
  const q = scoped(LabReportVersion, clinicId);
  const doc = version
    ? await q.findOne({ labOrderId: orderId, version }).lean()
    : await q.findOne({ labOrderId: orderId }).sort({ version: -1 }).lean();
  return doc ? { ...serializeDoc(doc), labOrderId: String(doc.labOrderId) } : null;
}

export async function findByVerifyCode(clinicId, code) {
  const doc = await scoped(LabReportVersion, clinicId).findOne({ verifyCode: code }).lean();
  if (!doc) return null;
  const order = await scoped(LabOrder, clinicId).findById(doc.labOrderId).lean();
  const latest = order?.currentVersion ?? doc.version;
  return { version: { ...serializeDoc(doc), labOrderId: String(doc.labOrderId) }, order: orderView(order), isLatest: doc.version === latest };
}
