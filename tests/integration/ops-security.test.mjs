// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration` (আলাদা টেস্ট ডাটাবেস; শেষে ডাটাবেস মুছে যায়)
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import mongoose from "mongoose";
import { createLimiter, createMemoryStore, loginKeys } from "../../src/lib/security/rate-limit.js";
import { createMongoStore } from "../../src/lib/security/rate-limit-mongo.js";
import { createStaffService } from "../../src/lib/staff/service.js";
import { createResetLink, redeemResetToken } from "../../src/lib/staff/reset.js";
import { isKnownDomain } from "../../src/lib/ops/domain-check.js";
import { clinicDomainLookup } from "../../src/lib/ops/domain-lookup.js";
import { streamClinicExport } from "../../src/lib/ops/export-service.js";
import Clinic from "../../src/lib/models/Clinic.js";
import Patient from "../../src/lib/models/Patient.js";
import Doctor from "../../src/lib/models/Doctor.js";
import Test from "../../src/lib/models/Test.js";
import AuditLog from "../../src/lib/models/AuditLog.js";
import RateLimit from "../../src/lib/models/RateLimit.js";
import SubscriptionPayment from "../../src/lib/models/SubscriptionPayment.js";
import { scoped } from "../../src/lib/db/scoped.js";

const uri = process.env.MONGODB_URI_TEST;
const skip = !uri && "MONGODB_URI_TEST সেট করা নেই";

async function withDb(fn) {
  await mongoose.connect(uri, { dbName: `ops_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}` });
  try {
    await Promise.all([Clinic, Patient, Doctor, Test, AuditLog, RateLimit, SubscriptionPayment].map((m) => m.init()));
    await fn(mongoose.connection.db);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

function readZipNames(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString("utf8");
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    out[name] = zlib.inflateRawSync(buf.subarray(start, start + csize)).toString("utf8");
    p += 46 + nlen;
  }
  return out;
}

test("লকআউট: Mongo স্টোরে টিকে থাকে, সফল লগইনে রিসেট, TTL ইনডেক্স আছে", { skip }, async () => {
  await withDb(async () => {
    const t = Date.now();
    const mk = () => createLimiter({ stores: [createMemoryStore(), createMongoStore()], now: () => t });
    const k = loginKeys({ ip: "1.2.3.4", email: "victim@x.com" });
    const items = [k.ipEmail, k.email, k.ip];

    const l1 = mk();
    for (let i = 0; i < 4; i++) await l1.fail(items);
    assert.equal((await l1.check(items)).allowed, true);
    await l1.fail(items);
    assert.equal((await l1.check(items)).allowed, false);

    // "রিস্টার্ট": নতুন মেমরি, একই Mongo
    const l2 = mk();
    const r = await l2.check(items);
    assert.equal(r.allowed, false);
    assert.ok(r.retryAfterMs > 0);

    // অন্য IP থেকে একই ইমেইল ঢুকতে পারে (email কী এর সীমা আলাদা, উঁচু)
    const other = loginKeys({ ip: "9.9.9.9", email: "victim@x.com" });
    assert.equal((await l2.check([other.ipEmail])).allowed, true);

    // অন্য ইমেইল প্রভাবিত নয়
    const another = loginKeys({ ip: "1.2.3.4", email: "other@x.com" });
    assert.equal((await l2.check([another.ipEmail])).allowed, true);

    await l2.succeed([k.ipEmail, k.email]);
    assert.equal((await mk().check([k.ipEmail, k.email])).allowed, true);

    const idx = await RateLimit.collection.indexes();
    assert.ok(idx.some((i) => i.key.expireAt === 1 && i.expireAfterSeconds === 0), "TTL ইনডেক্স");
  });
});

function fakeStaff(db) {
  let n = 0;
  // Better Auth ছাড়া: সরাসরি user/account ডক বসায় (সার্ভিসের লজিক পরীক্ষা)
  const createUser = async ({ name, email, role, clinicId }) => {
    if (await db.collection("user").findOne({ email: email.toLowerCase() })) {
      const { AppError } = await import("../../src/lib/errors.js");
      throw new AppError(409, "email_exists", "এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে");
    }
    const _id = new mongoose.Types.ObjectId();
    await db.collection("user").insertOne({ _id, name, email: email.toLowerCase(), role, clinicId: String(clinicId), createdAt: new Date(), n: ++n });
    await db.collection("account").insertOne({ userId: _id, providerId: "credential", password: "old-hash" });
  };
  return createStaffService({ db, createUser, hashPassword: async (p) => `hash(${p})` });
}

test("স্টাফ: সীমা, অন্য ক্লিনিক IDOR, শেষ অ্যাডমিন, নিষ্ক্রিয়করণে সেশন বাতিল", { skip }, async () => {
  await withDb(async (db) => {
    const A = { id: String(new mongoose.Types.ObjectId()), limits: { maxStaff: 3 } };
    const B = { id: String(new mongoose.Types.ObjectId()), limits: { maxStaff: 3 } };
    const staff = fakeStaff(db);
    const mkInput = (n, role = "receptionist") => ({ name: `Staff ${n}`, email: `s${n}@a.com`, password: "Str0ng-pass1", role });

    const admin = await staff.create({ clinic: A, input: mkInput(0, "clinic_admin") });
    const s1 = await staff.create({ clinic: A, input: mkInput(1) });
    await staff.create({ clinic: A, input: mkInput(2) });
    await assert.rejects(() => staff.create({ clinic: A, input: mkInput(3) }), (e) => e.code === "staff_limit_reached");
    assert.equal(await staff.countActive(A.id), 3);

    // অন্য ক্লিনিকের সীমা আলাদা
    await staff.create({ clinic: B, input: { ...mkInput(9), email: "b@b.com" } });

    // দুর্বল পাসওয়ার্ড, সুপার-অ্যাডমিন রোল
    await assert.rejects(() => staff.create({ clinic: B, input: { ...mkInput(8), password: "password123" } }), (e) => e.code === "weak_password");
    await assert.rejects(() => staff.create({ clinic: B, input: { ...mkInput(7), role: "super_admin" } }), (e) => e.code === "invalid_role");

    // IDOR: B এর অ্যাডমিন A এর স্টাফে হাত দিতে পারে না
    await assert.rejects(() => staff.update({ clinic: B, actorId: "x", id: s1.id, patch: { active: false } }), (e) => e.status === 404);
    assert.equal((await staff.list(B.id)).length, 1);
    assert.equal(await staff.findInClinic(B.id, s1.id), null);
    await assert.rejects(() => staff.setPassword({ clinicId: B.id, userId: s1.id, password: "Another-pass1" }), (e) => e.status === 404);

    // নিষ্ক্রিয়করণ: সেশন মোছে, জায়গা খালি হয়
    await db.collection("session").insertOne({ userId: new mongoose.Types.ObjectId(s1.id), token: "t1" });
    const res = await staff.update({ clinic: A, actorId: admin.id, id: s1.id, patch: { active: false } });
    assert.deepEqual(res.events, ["deactivate"]);
    assert.equal(await db.collection("session").countDocuments({}), 0);
    assert.equal(await staff.countActive(A.id), 2);
    await staff.create({ clinic: A, input: mkInput(3) });
    await assert.rejects(() => staff.update({ clinic: A, actorId: admin.id, id: s1.id, patch: { active: true } }), (e) => e.code === "staff_limit_reached");

    // নিজেকে নিষ্ক্রিয়/রোল বদল নয়; শেষ অ্যাডমিন সুরক্ষিত
    await assert.rejects(() => staff.update({ clinic: A, actorId: admin.id, id: admin.id, patch: { active: false } }), (e) => e.code === "self_deactivate");
    await assert.rejects(() => staff.update({ clinic: A, actorId: admin.id, id: admin.id, patch: { role: "cashier" } }), (e) => e.code === "self_role_change");
    const other = await staff.update({ clinic: A, actorId: "someone-else", id: admin.id, patch: { role: "cashier" } }).catch((e) => e);
    assert.equal(other.code, "last_admin");

    // mass assignment: সার্ভিস শুধু name/role/active পড়ে; clinicId পাঠালেও বদলায় না
    await staff.update({ clinic: A, actorId: admin.id, id: s1.id, patch: { clinicId: B.id, disabled: false, role: undefined } }).catch(() => {});
    assert.equal((await db.collection("user").findOne({ email: "s1@a.com" })).clinicId, A.id);
  });
});

test("পাসওয়ার্ড রিসেট লিংক: একবার, মেয়াদ, ক্লিনিক-সীমা, দুর্বল পাসওয়ার্ডে টোকেন নষ্ট হয় না", { skip }, async () => {
  await withDb(async (db) => {
    const A = { id: String(new mongoose.Types.ObjectId()), limits: { maxStaff: 5 } };
    const B = { id: String(new mongoose.Types.ObjectId()), limits: { maxStaff: 5 } };
    const staff = fakeStaff(db);
    const u = await staff.create({ clinic: A, input: { name: "Rahim", email: "r@a.com", password: "Str0ng-pass1", role: "cashier" } });

    const { token } = await createResetLink({ staff, clinic: A, actor: { id: "adm", name: "Admin" }, userId: u.id });
    const raw = await mongoose.connection.db.collection("passwordresettokens").findOne({});
    assert.ok(raw.tokenHash && !JSON.stringify(raw).includes(token), "আসল টোকেন জমা হয় না");

    // অন্য ক্লিনিকে কাজ করে না
    await assert.rejects(() => redeemResetToken({ staff, clinicId: B.id, token, password: "Brand-new-pass1" }), (e) => e.code === "invalid_token");
    // দুর্বল পাসওয়ার্ডে টোকেন নষ্ট হয় না
    await assert.rejects(() => redeemResetToken({ staff, clinicId: A.id, token, password: "password123" }), (e) => e.code === "weak_password");

    await db.collection("session").insertOne({ userId: new mongoose.Types.ObjectId(u.id), token: "old" });
    await redeemResetToken({ staff, clinicId: A.id, token, password: "Brand-new-pass1" });
    const acct = await db.collection("account").findOne({ providerId: "credential" });
    assert.equal(acct.password, "hash(Brand-new-pass1)");
    assert.equal(await db.collection("session").countDocuments({}), 0, "সব সেশন বাতিল");

    // দ্বিতীয়বার নয়
    await assert.rejects(() => redeemResetToken({ staff, clinicId: A.id, token, password: "Another-pass22" }), (e) => e.code === "invalid_token");

    // মেয়াদোত্তীর্ণ
    const t2 = await createResetLink({ staff, clinic: A, actor: {}, userId: u.id, now: new Date(Date.now() - 25 * 3600 * 1000) });
    await assert.rejects(() => redeemResetToken({ staff, clinicId: A.id, token: t2.token, password: "Another-pass22" }), (e) => e.code === "invalid_token");

    // নিষ্ক্রিয় ইউজারের লিংক হয় না
    await staff.update({ clinic: A, actorId: "x", id: u.id, patch: { active: false } });
    await assert.rejects(() => createResetLink({ staff, clinic: A, actor: {}, userId: u.id }), (e) => e.status === 404);
  });
});

test("এক্সপোর্ট: শুধু নিজের ক্লিনিকের সারি, সংবেদনশীল ফিল্ড নেই, অডিট লেখা হয়", { skip }, async () => {
  await withDb(async (db) => {
    const a = await Clinic.create({ name: "A", slug: "aaa" });
    const b = await Clinic.create({ name: "B", slug: "bbb" });
    const A = String(a._id), B = String(b._id);
    await scoped(Patient, A).create({ patientNo: "A-1", patientSeq: 1, name: "রোগী-এ", age: 30, gender: "male" });
    await scoped(Patient, B).create({ patientNo: "B-1", patientSeq: 1, name: "রোগী-বি", age: 40, gender: "female" });
    await scoped(Doctor, A).create({ name: "ডা. এ", photo: "data:image/png;base64,SECRETPHOTO" });
    await scoped(Doctor, B).create({ name: "ডা. বি" });
    await scoped(Test, B).create({ code: "BONLY", name: "B test", price: 1000 });
    // অন্য ফেজের কালেকশন: ইনভয়েস
    await db.collection("invoices").insertMany([
      { clinicId: a._id, invoiceNo: "A-INV-1", total: 50000, paid: 50000, due: 0, status: "active", createdAt: new Date() },
      { clinicId: b._id, invoiceNo: "B-INV-1", total: 99900, paid: 0, due: 99900, status: "active", createdAt: new Date() },
    ]);

    const chunks = [];
    const gen = streamClinicExport({ clinicId: A, user: { id: "u1", name: "Admin" }, role: "clinic_admin" }, { id: A, name: "A", slug: "aaa" }, { by: "test" });
    for await (const c of gen) chunks.push(Buffer.from(c));
    const files = readZipNames(Buffer.concat(chunks));

    assert.ok(files["patients.csv"].includes("A-1"));
    assert.ok(!files["patients.csv"].includes("B-1"));
    assert.ok(files["invoices.csv"].includes("A-INV-1"));
    assert.ok(!files["invoices.csv"].includes("B-INV-1"));
    assert.ok(!files["invoices.csv"].includes("99900"));
    assert.ok(files["doctors.csv"].includes("ডা. এ"));
    assert.ok(!files["doctors.csv"].includes("ডা. বি"));
    assert.ok(!files["doctors.csv"].includes("SECRETPHOTO"));
    assert.ok(!files["tests.csv"].includes("BONLY"), "A এর টেস্ট ফাঁকা");
    for (const f of ["payments.csv", "commissions.csv"]) assert.ok(files[f].startsWith("\ufeff"), `${f} হেডার আছে`);
    const manifest = JSON.parse(files["manifest.json"]);
    assert.equal(manifest.rows.patients, 1);
    assert.equal(manifest.rows.invoices, 1);

    const audits = await scoped(AuditLog, A).find({ action: /^clinic\.export/ }).lean();
    assert.deepEqual(audits.map((x) => x.action).sort(), ["clinic.export.done", "clinic.export.start"]);
    assert.equal((await scoped(AuditLog, B).find({}).lean()).length, 0, "B তে অডিট যায়নি");
  });
});

test("domain-check: শুধু পরিচিত ক্লিনিক হোস্ট (আসল ডাটাবেসে)", { skip }, async () => {
  await withDb(async () => {
    await Clinic.create({ name: "F", slug: "fahim", customDomain: "fahimdiagnostic.com" });
    const env = { rootDomain: "yourapp.com", adminHost: "admin.yourapp.com", lookup: clinicDomainLookup };
    assert.equal(await isKnownDomain("fahim.yourapp.com", env), true);
    assert.equal(await isKnownDomain("fahimdiagnostic.com", env), true);
    assert.equal(await isKnownDomain("www.fahimdiagnostic.com", env), true);
    assert.equal(await isKnownDomain("ghost.yourapp.com", env), false);
    assert.equal(await isKnownDomain("evil.com", env), false);
    assert.equal(await isKnownDomain("x.fahimdiagnostic.com", env), false);
  });
});

test("সাবস্ক্রিপশন পেমেন্ট: ক্লিনিক ভেদে আলাদা, $max এ মেয়াদ কমে না", { skip }, async () => {
  await withDb(async () => {
    const a = await Clinic.create({ name: "A", slug: "aaa", subscription: { expiresAt: new Date("2027-06-01T00:00:00Z") } });
    const b = await Clinic.create({ name: "B", slug: "bbb" });
    await scoped(SubscriptionPayment, a._id).create({ amount: 100, method: "cash", periodStart: "2026-01-01", periodEnd: "2026-01-31", receivedBy: "u" });
    assert.equal((await scoped(SubscriptionPayment, b._id).find({})).length, 0);
    assert.equal((await scoped(SubscriptionPayment, a._id).find({})).length, 1);
    await Clinic.updateOne({ _id: a._id }, { $max: { "subscription.expiresAt": new Date("2026-02-01T00:00:00Z") } });
    assert.equal((await Clinic.findById(a._id)).subscription.expiresAt.toISOString(), "2027-06-01T00:00:00.000Z");
    await assert.rejects(() => SubscriptionPayment.create({ clinicId: a._id, amount: 10.5, method: "cash", periodStart: "x", periodEnd: "y", receivedBy: "u" }));
  });
});
