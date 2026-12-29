// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration` (আলাদা টেস্ট ডাটাবেস দিন; শেষে মুছে ফেলা হয়)
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectDB } from "../../src/lib/db/connect.js";
import { scoped } from "../../src/lib/db/scoped.js";
import Clinic from "../../src/lib/models/Clinic.js";
import SmsLog from "../../src/lib/models/SmsLog.js";
import SmsCreditLedger from "../../src/lib/models/SmsCreditLedger.js";
import AuditLog from "../../src/lib/models/AuditLog.js";
import { sendSms } from "../../src/lib/sms/service.js";
import { getBalance, topUpCredits } from "../../src/lib/sms/credits.js";
import { saveSmsSettings } from "../../src/lib/sms/settings-service.js";
import { handleAppointmentCreated, handleReportApproved } from "../../src/lib/sms/handlers.js";
import { createConsoleProvider } from "../../src/lib/sms/providers/console.js";

const uri = process.env.MONGODB_URI_TEST;
const opts = { skip: !uri && "MONGODB_URI_TEST সেট করা নেই" };

const quiet = createConsoleProvider({ log: () => {} });
const okProvider = { name: "fake-ok", send: async () => ({ ok: true, providerRef: "ref-1", error: null }) };
const failProvider = { name: "fake-fail", send: async () => ({ ok: false, providerRef: null, error: "গেটওয়ে ডাউন" }) };
const throwProvider = { name: "fake-throw", send: async () => { throw new Error("boom"); } };

async function withDb(fn) {
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = `sms_phase7_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await connectDB();
  await Promise.all([Clinic.init(), SmsLog.init(), SmsCreditLedger.init(), AuditLog.init()]);
  const origLog = console.log;
  try {
    await fn();
  } finally {
    console.log = origLog;
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

let n = 0;
async function makeClinic(credits, modules = { sms: true }) {
  n += 1;
  const c = await Clinic.create({ name: `Clinic ${n}`, slug: `c${n}-${Date.now()}`, modules, limits: { smsCredits: credits } });
  return String(c._id);
}
const ctxOf = (clinicId, smsOn = true) => ({ clinicId, clinic: { modules: { sms: smsOn } }, user: { id: "u1", name: "Tester" }, role: "clinic_admin" });
const ledgerSum = async (clinicId) => (await scoped(SmsCreditLedger, clinicId).find().lean()).reduce((s, r) => s + r.delta, 0);

test("tenant isolation: লগ ও লেজার ক্লিনিক ভেদে আলাদা, ক্রেডিট অন্যের কাটে না", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(10);
    const B = await makeClinic(10);
    const res = await sendSms(ctxOf(A), { to: "01712345678", text: "hello", provider: okProvider, template: "manual" });
    assert.equal(res.ok, true);

    assert.equal(await getBalance(A), 9);
    assert.equal(await getBalance(B), 10, "B এর ক্রেডিট অক্ষত");
    assert.equal((await scoped(SmsLog, B).find().lean()).length, 0);
    assert.equal((await scoped(SmsCreditLedger, B).find().lean()).length, 0);
    assert.equal(await scoped(SmsLog, B).findById(res.logId), null, "B, A এর লগ ID দিয়েও পায় না");

    // B এর স্কোপ থেকে A এর লগ বদলানো যায় না
    const upd = await scoped(SmsLog, B).updateOne({ _id: res.logId }, { $set: { status: "failed" } });
    assert.equal(upd.modifiedCount, 0);
    assert.equal((await scoped(SmsLog, A).findById(res.logId).lean()).status, "sent");

    // একই dedupeKey দুই ক্লিনিকে আলাদা
    const dA = await sendSms(ctxOf(A), { to: "01712345678", text: "x", provider: okProvider, dedupeKey: "same-key" });
    const dB = await sendSms(ctxOf(B), { to: "01712345678", text: "x", provider: okProvider, dedupeKey: "same-key" });
    assert.equal(dA.ok && dB.ok, true);
    assert.equal(dA.duplicate, undefined);
    assert.equal(dB.duplicate, undefined);
  });
});

test("সমান্তরাল পাঠানো: ক্রেডিট কখনো ঋণাত্মক হয় না, ঠিক ততগুলোই সফল", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(5);
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) => sendSms(ctxOf(A), { to: "01712345678", text: `msg ${i}`, provider: okProvider, dedupeKey: `k${i}` }))
    );
    const sent = results.filter((r) => r.ok);
    const rejected = results.filter((r) => !r.ok);
    assert.equal(sent.length, 5);
    assert.equal(rejected.length, 20);
    assert.ok(rejected.every((r) => r.errorCode === "insufficient_credits"));
    assert.equal(await getBalance(A), 0);

    const rows = await scoped(SmsCreditLedger, A).find().lean();
    assert.equal(rows.length, 5);
    assert.ok(rows.every((r) => r.balanceAfter >= 0 && r.delta === -1));
    assert.equal(await ledgerSum(A), -5);

    const logs = await scoped(SmsLog, A).find().lean();
    assert.equal(logs.filter((l) => l.status === "sent").length, 5);
    const failed = logs.filter((l) => l.status === "failed");
    assert.equal(failed.length, 20);
    assert.ok(failed.every((l) => l.cost === 0 && l.errorCode === "insufficient_credits" && l.error));
  });
});

test("বহু-সেগমেন্ট SMS: সেগমেন্ট সংখ্যাই খরচ, সমান্তরালেও ওভারড্র নয়", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(7);
    const bangla = "আ".repeat(135); // ইউনিকোড ৩ সেগমেন্ট
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => sendSms(ctxOf(A), { to: "01712345678", text: bangla, provider: okProvider, dedupeKey: `m${i}` }))
    );
    assert.equal(results.filter((r) => r.ok).length, 2); // ৭ ক্রেডিটে ৩+৩
    assert.equal(await getBalance(A), 1);
    const logs = (await scoped(SmsLog, A).find({ status: "sent" }).lean());
    assert.ok(logs.every((l) => l.segments === 3 && l.cost === 3 && l.encoding === "UNICODE"));
  });
});

test("প্রোভাইডার ব্যর্থ বা exception হলে ক্রেডিট ফেরত, কারণ লগে", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(4);
    const r1 = await sendSms(ctxOf(A), { to: "01712345678", text: "a", provider: failProvider });
    assert.equal(r1.ok, false);
    assert.equal(r1.error, "গেটওয়ে ডাউন");
    const r2 = await sendSms(ctxOf(A), { to: "01712345678", text: "b", provider: throwProvider });
    assert.equal(r2.ok, false);
    assert.match(r2.error, /boom/);
    assert.equal(await getBalance(A), 4, "ব্যর্থ পাঠানোয় ক্রেডিট ফেরত");

    const logs = await scoped(SmsLog, A).find().lean();
    assert.equal(logs.length, 2);
    assert.ok(logs.every((l) => l.status === "failed" && l.cost === 0 && l.errorCode === "provider_error"));
    const reasons = (await scoped(SmsCreditLedger, A).find().lean()).map((r) => r.reason).sort();
    assert.deepEqual(reasons, ["refund", "refund", "send", "send"]);
    assert.equal(await ledgerSum(A), 0);
  });
});

test("ভুল নম্বর/খালি টেক্সট/ক্রেডিট নেই: ক্রেডিট কাটে না; throwOnNoCredits এ 402", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(2);
    const bad = await sendSms(ctxOf(A), { to: "12345", text: "x", provider: okProvider });
    assert.equal(bad.errorCode, "invalid_phone");
    const empty = await sendSms(ctxOf(A), { to: "01712345678", text: "", provider: okProvider });
    assert.equal(empty.errorCode, "empty_text");
    const huge = await sendSms(ctxOf(A), { to: "01712345678", text: "আ".repeat(900), provider: okProvider });
    assert.equal(huge.errorCode, "too_long");
    assert.equal(await getBalance(A), 2);

    const Z = await makeClinic(0);
    await assert.rejects(
      () => sendSms(ctxOf(Z), { to: "01712345678", text: "x", provider: okProvider, throwOnNoCredits: true }),
      (err) => err.status === 402 && err.code === "insufficient_credits"
    );
    assert.equal(await getBalance(Z), 0);
    assert.equal((await scoped(SmsLog, Z).find().lean())[0].errorCode, "insufficient_credits");
  });
});

test("dedupeKey: একই ইভেন্ট দুবার এলে একটাই SMS, একবারই ক্রেডিট কাটে", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(10);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => sendSms(ctxOf(A), { to: "01712345678", text: "x", provider: okProvider, dedupeKey: "appointment.created:abc" }))
    );
    assert.equal(results.filter((r) => r.duplicate).length, 4);
    assert.equal((await scoped(SmsLog, A).find().lean()).length, 1);
    assert.equal(await getBalance(A), 9);
  });
});

test("টপ-আপ: ব্যালেন্স ও লেজার; অবৈধ পরিমাণ বাতিল; সমান্তরাল টপ-আপ+পাঠানো মেলে", opts, async () => {
  await withDb(async () => {
    const A = await makeClinic(0);
    await assert.rejects(() => topUpCredits({ clinicId: A, amount: 0 }));
    await assert.rejects(() => topUpCredits({ clinicId: A, amount: -3 }));
    await assert.rejects(() => topUpCredits({ clinicId: A, amount: 1.5 }));
    const r = await topUpCredits({ clinicId: A, amount: 10, note: "বিকাশে পেমেন্ট", by: { id: "sa", name: "Super" } });
    assert.equal(r.balanceAfter, 10);
    const row = (await scoped(SmsCreditLedger, A).find({ reason: "topup" }).lean())[0];
    assert.deepEqual([row.delta, row.balanceAfter, row.byName, row.note], [10, 10, "Super", "বিকাশে পেমেন্ট"]);

    await Promise.all([
      ...Array.from({ length: 10 }, (_, i) => sendSms(ctxOf(A), { to: "01712345678", text: "x", provider: okProvider, dedupeKey: `p${i}` })),
      topUpCredits({ clinicId: A, amount: 5 }),
    ]);
    const bal = await getBalance(A);
    assert.ok(bal >= 0);
    assert.equal(bal, await ledgerSum(A), "ব্যালেন্স = লেজারের যোগফল (শুরু ০)");
  });
});

test("মডিউল বন্ধ: ইভেন্ট হ্যান্ডলার কিছুই পাঠায় না/লেখে না; চালু হলে একবারই", opts, async () => {
  await withDb(async () => {
    console.log = () => {}; // console প্রোভাইডারের আউটপুট চুপ
    const off = await makeClinic(10, { sms: false });
    const on = await makeClinic(10, { sms: true });
    const appt = { id: "ap1", status: "booked", patientName: "রহিম", patientPhone: "01712345678", doctorName: "ডা. ক", serialNo: 3, date: "2026-12-06" };

    await handleAppointmentCreated({ ctx: ctxOf(off, false), appointment: appt });
    assert.equal((await scoped(SmsLog, off).find().lean()).length, 0);
    assert.equal(await getBalance(off), 10);

    await handleAppointmentCreated({ ctx: ctxOf(on, true), appointment: appt });
    await handleAppointmentCreated({ ctx: ctxOf(on, true), appointment: appt }); // রিট্রাই
    const logs = await scoped(SmsLog, on).find().lean();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, "sent");
    assert.equal(logs[0].template, "appointment_created");
    assert.ok(logs[0].body.includes("রহিম"));
    assert.equal(await getBalance(on), 10 - logs[0].segments);

    const order = { id: "lo1", invoiceNo: "INV-9", patient: { name: "সুমি", phone: "01812345678" } };
    await handleReportApproved({ ctx: ctxOf(on, true), labOrder: order, version: { version: 1 } });
    await handleReportApproved({ ctx: ctxOf(on, true), labOrder: order, version: { version: 2 } }); // সংশোধন: আবার SMS নয়
    assert.equal((await scoped(SmsLog, on).find({ template: "report_ready" }).lean()).length, 1);
  });
});

test("টেমপ্লেট বন্ধ করলে SMS যায় না; secret অডিট লগে ঢোকে না", opts, async () => {
  await withDb(async () => {
    console.log = () => {};
    const A = await makeClinic(10);
    const ctx = ctxOf(A);
    const pub = await saveSmsSettings(ctx, {
      provider: "console",
      secret: "S3CR3T-KEY",
      templates: { appointment_created: { enabled: false, text: "{patientName} সিরিয়াল {serialNo}" } },
    });
    assert.equal(pub.hasSecret, true);
    assert.equal(JSON.stringify(pub).includes("S3CR3T-KEY"), false);

    await handleAppointmentCreated({
      ctx,
      appointment: { id: "ap2", status: "booked", patientName: "রহিম", patientPhone: "01712345678", doctorName: "ডা.", serialNo: 1, date: "2026-12-06" },
    });
    assert.equal((await scoped(SmsLog, A).find().lean()).length, 0);

    const audits = await scoped(AuditLog, A).find().lean();
    assert.ok(audits.length >= 1);
    assert.equal(JSON.stringify(audits).includes("S3CR3T-KEY"), false, "secret অডিটে নেই");

    // secret মুছে ফেলা
    const cleared = await saveSmsSettings(ctx, { clearSecret: true });
    assert.equal(cleared.hasSecret, false);
  });
});
