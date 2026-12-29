import test from "node:test";
import assert from "node:assert/strict";
import { visibleNav, visibleSettingsLinks } from "../../src/lib/nav.config.js";
import { MODULE_KEYS } from "../../src/lib/config/modules.config.js";
import { hasPermission } from "../../src/lib/permissions.js";
import { __resetEvents, emit } from "../../src/lib/events/index.js";
import { handleAppointmentCreated, handleReportApproved } from "../../src/lib/sms/handlers.js";

const all = { modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) };
const none = { modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, false])) };
const ids = (clinic, role) => visibleNav(clinic, role).map((i) => i.id);

test("নেভ: sms, analytics, audit এখন built এবং ক্লিনিক অ্যাডমিন দেখে", () => {
  const admin = ids(all, "clinic_admin");
  for (const id of ["sms", "analytics", "audit"]) assert.ok(admin.includes(id), id);
  assert.ok(visibleSettingsLinks(all, "clinic_admin").some((l) => l.id === "sms"));
});

test("নেভ: মডিউল বন্ধ হলে sms/analytics লুকায়, অডিট (কোর) থাকে", () => {
  const admin = ids(none, "clinic_admin");
  assert.ok(!admin.includes("sms"));
  assert.ok(!admin.includes("analytics"));
  assert.ok(admin.includes("audit"));
  assert.ok(!visibleSettingsLinks(none, "clinic_admin").some((l) => l.id === "sms"));
});

test("নেভ/পারমিশন: রোল অনুযায়ী", () => {
  const rec = ids(all, "receptionist");
  assert.ok(rec.includes("sms"));
  assert.ok(!rec.includes("audit"));
  assert.ok(!rec.includes("analytics"));
  assert.ok(ids(all, "accountant").includes("analytics"));
  assert.ok(!ids(all, "accountant").includes("audit"));
  assert.equal(hasPermission("receptionist", "sms.manage"), false);
  assert.equal(hasPermission("cashier", "sms.view"), false);
  assert.equal(hasPermission("lab_tech", "staff.manage"), false);
  assert.equal(hasPermission("clinic_admin", "staff.manage"), true);
  assert.equal(hasPermission("clinic_admin", "sms.manage"), true);
});

const apptPayload = (modules) => ({
  ctx: { clinicId: "c1", clinic: { modules }, user: { id: "u1" } },
  appointment: { id: "a1", status: "booked", patientName: "রহিম", patientPhone: "01712345678", doctorName: "ডা. ক", serialNo: 1, date: "2026-12-06" },
});

test("হ্যান্ডলার: SMS মডিউল বন্ধ থাকলে সঙ্গে সঙ্গে ফেরে (ডাটাবেসে যায় না, throw করে না)", async () => {
  await handleAppointmentCreated(apptPayload({ sms: false }));
  await handleAppointmentCreated(apptPayload({}));
  await handleAppointmentCreated({});
  await handleAppointmentCreated(undefined);
  await handleReportApproved({ ctx: { clinicId: "c1", clinic: { modules: { sms: false } } }, labOrder: {} });
});

test("হ্যান্ডলার: ডাটাবেস না থাকলেও (মডিউল চালু) কখনো throw করে না", async () => {
  const saved = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  const origError = console.error;
  const errors = [];
  console.error = (...a) => errors.push(a);
  try {
    await handleAppointmentCreated(apptPayload({ sms: true }));
    await handleReportApproved({ ctx: { clinicId: "c1", clinic: { modules: { sms: true } } }, labOrder: { id: "l1", patient: { phone: "01712345678" } } });
  } finally {
    console.error = origError;
    if (saved !== undefined) process.env.MONGODB_URI = saved;
  }
  assert.ok(errors.length >= 1, "ব্যর্থতা লগে যায়, ছোঁড়া হয় না");
});

test("register.js: emit করলে SMS হ্যান্ডলার নিবন্ধিত হয়ে মডিউল-বন্ধ ক্লিনিকে নিরীহ", async () => {
  __resetEvents();
  await emit("appointment.created", apptPayload({ sms: false }));
  await emit("lab.report_approved", { ctx: { clinicId: "c1", clinic: { modules: {} } }, labOrder: {}, version: {} });
});
