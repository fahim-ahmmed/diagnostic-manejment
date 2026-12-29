import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TEMPLATES, PLACEHOLDERS, TEMPLATE_AVAILABLE, TEMPLATE_KEYS, placeholdersIn, renderTemplate, validateTemplateText,
} from "../../src/lib/sms/render.js";
import { mergeSmsSettings, publicSmsSettings } from "../../src/lib/sms/settings.js";
import { buildAppointmentSms, buildDueReminderSms, buildReportReadySms } from "../../src/lib/sms/events-build.js";
import { countSmsSegments } from "../../src/lib/sms/segments.js";

test("renderTemplate: সব প্লেসহোল্ডার বদলায়", () => {
  const out = renderTemplate("{patientName}|{serialNo}|{doctorName}|{date}|{invoiceNo}|{due}", {
    patientName: "রহিম", serialNo: 7, doctorName: "ডা. করিম", date: "০৬/১২/২০২৬", invoiceNo: "INV-1", due: "৳ ৫০০",
  });
  assert.equal(out, "রহিম|7|ডা. করিম|০৬/১২/২০২৬|INV-1|৳ ৫০০");
});

test("renderTemplate: একই প্লেসহোল্ডার একাধিকবার, 0 মান টিকে থাকে", () => {
  assert.equal(renderTemplate("{serialNo}-{serialNo}", { serialNo: 0 }), "0-0");
});

test("renderTemplate: মান না থাকলে ফাঁকা; অপরিচিত {x} যেমন আছে তেমন", () => {
  assert.equal(renderTemplate("A {patientName} B {nope} C {due}", { due: null }), "A  B {nope} C ");
});

test("renderTemplate: এক পাসে বদলায়, মানের ভেতরের {…} আবার বদলায় না", () => {
  assert.equal(renderTemplate("{patientName} {due}", { patientName: "{due}", due: "৳ ১" }), "{due} ৳ ১");
});

test("renderTemplate: null/undefined টেমপ্লেট নিরাপদ", () => {
  assert.equal(renderTemplate(undefined, {}), "");
  assert.equal(renderTemplate("কোনো প্লেসহোল্ডার নেই", undefined), "কোনো প্লেসহোল্ডার নেই");
});

test("placeholdersIn ও validateTemplateText", () => {
  assert.deepEqual(placeholdersIn("{a} {patientName} {a}"), ["a", "patientName"]);
  assert.equal(validateTemplateText("হ্যালো {patientName}").ok, true);
  const bad = validateTemplateText("হ্যালো {patientNme}");
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.unknown, ["patientNme"]);
  assert.equal(validateTemplateText("   ").ok, false);
});

test("ডিফল্ট টেমপ্লেট বৈধ এবং শুধু উপলব্ধ প্লেসহোল্ডার ব্যবহার করে", () => {
  assert.deepEqual(Object.keys(DEFAULT_TEMPLATES).sort(), [...TEMPLATE_KEYS].sort());
  for (const key of TEMPLATE_KEYS) {
    assert.equal(validateTemplateText(DEFAULT_TEMPLATES[key].text).ok, true, key);
    for (const p of placeholdersIn(DEFAULT_TEMPLATES[key].text)) {
      assert.ok(TEMPLATE_AVAILABLE[key].includes(p), `${key} এ ${p} এর মান আসে না`);
      assert.ok(PLACEHOLDERS.includes(p));
    }
  }
});

test("mergeSmsSettings: ডিফল্ট, আংশিক ওভাররাইড, অবৈধ provider", () => {
  const d = mergeSmsSettings(undefined);
  assert.equal(d.provider, "console");
  assert.equal(d.templates.appointment_created.enabled, true);
  const m = mergeSmsSettings({ provider: "xyz", templates: { report_ready: { enabled: false, text: "  " } } });
  assert.equal(m.provider, "console");
  assert.equal(m.templates.report_ready.enabled, false);
  assert.equal(m.templates.report_ready.text, DEFAULT_TEMPLATES.report_ready.text); // ফাঁকা টেক্সট ডিফল্টে ফেরে
});

test("publicSmsSettings: secret কখনো বের হয় না", () => {
  const pub = publicSmsSettings(mergeSmsSettings({ provider: "bulksmsbd", secret: "TOP-SECRET" }));
  assert.equal(pub.hasSecret, true);
  assert.equal(JSON.stringify(pub).includes("TOP-SECRET"), false);
  assert.equal("secret" in pub, false);
});

const settings = mergeSmsSettings({});
const appt = {
  id: "a1", status: "booked", patientName: "রহিম", patientPhone: "01712345678", doctorName: "ডা. ফারহানা", serialNo: 12, date: "2026-12-06",
};

test("appointment.created → সিরিয়াল SMS", () => {
  const r = buildAppointmentSms(appt, settings);
  assert.equal(r.ok, true);
  assert.equal(r.to, "01712345678");
  assert.equal(r.template, "appointment_created");
  assert.equal(r.dedupeKey, "appointment.created:a1");
  assert.ok(r.text.includes("রহিম") && r.text.includes("ডা. ফারহানা") && r.text.includes("12") && r.text.includes("০৬/১২/২০২৬"));
  assert.equal(countSmsSegments(r.text).encoding, "UNICODE");
});

test("appointment.created: বন্ধ টেমপ্লেট, ফোন নেই, বাতিল অবস্থা হলে পাঠানো হয় না", () => {
  const off = mergeSmsSettings({ templates: { appointment_created: { enabled: false } } });
  assert.deepEqual(buildAppointmentSms(appt, off), { ok: false, reason: "template_disabled" });
  assert.equal(buildAppointmentSms({ ...appt, patientPhone: "" }, settings).reason, "no_phone");
  assert.equal(buildAppointmentSms({ ...appt, status: "cancelled" }, settings).reason, "not_booked");
  assert.equal(buildAppointmentSms(null, settings).reason, "no_data");
});

test("lab.report_approved → রিপোর্ট প্রস্তুত SMS (ল্যাব অর্ডার প্রতি একবার)", () => {
  const order = { id: "L9", invoiceNo: "FDC-2026-000123", patient: { name: "সুমি", phone: "01812345678" } };
  const r = buildReportReadySms(order, settings, new Date("2026-12-06T10:00:00Z"));
  assert.equal(r.ok, true);
  assert.equal(r.dedupeKey, "lab.report_approved:L9");
  assert.ok(r.text.includes("সুমি") && r.text.includes("FDC-2026-000123"));
  assert.equal(buildReportReadySms({ ...order, patient: { name: "সুমি" } }, settings).reason, "no_phone");
});

test("বাকির রিমাইন্ডার: টাকা ফরম্যাট, বাকি না থাকলে/বাতিল হলে বাদ", () => {
  const inv = { id: "i1", status: "active", invoiceNo: "INV-5", due: 50000, patient: { name: "জাহিদ", phone: "01912345678" } };
  const r = buildDueReminderSms(inv, settings, new Date("2026-12-06T10:00:00Z"));
  assert.equal(r.ok, true);
  assert.ok(r.text.includes("৳ ৫০০"));
  assert.equal(r.dedupeKey, undefined); // ম্যানুয়াল: বারবার পাঠানো যায়
  assert.equal(buildDueReminderSms({ ...inv, due: 0 }, settings).reason, "no_due");
  assert.equal(buildDueReminderSms({ ...inv, status: "cancelled" }, settings).reason, "invoice_cancelled");
  assert.equal(buildDueReminderSms({ ...inv, patient: { name: "জাহিদ" } }, settings).reason, "no_phone");
});
