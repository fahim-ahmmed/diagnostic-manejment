import test from "node:test";
import assert from "node:assert/strict";
import { visibleNav, visibleSettingsLinks } from "../../src/lib/nav.config.js";
import { hasPermission } from "../../src/lib/permissions.js";
import { MODULE_KEYS } from "../../src/lib/config/modules.config.js";
import { getTemplateDefault } from "../../src/lib/templates/registry.js";
import { DEFAULT_DISCHARGE_TEMPLATE } from "../../src/lib/inpatient/template-default.js";
import { normalizeInpatientSettings } from "../../src/lib/inpatient/settings.js";

const all = Object.fromEntries(MODULE_KEYS.map((k) => [k, true]));

test("নেভ: inpatient, delivery, ot ও সেটিংস লিংক এখন built", () => {
  const ids = visibleNav({ modules: all }, "clinic_admin").map((i) => i.id);
  assert.ok(ids.includes("inpatient"));
  assert.ok(ids.includes("delivery"));
  assert.ok(ids.includes("ot"));

  const sIds = visibleSettingsLinks({ modules: all }, "clinic_admin").map((i) => i.id);
  assert.ok(sIds.includes("inpatient"));
});

test("নেভ: মডিউল বন্ধ থাকলে inpatient/delivery/ot লুকায়", () => {
  const off = { modules: { ...all, inpatient: false, delivery: false, ot: false } };
  const ids = visibleNav(off, "clinic_admin").map((i) => i.id);
  assert.ok(!ids.includes("inpatient"));
  assert.ok(!ids.includes("delivery"));
  assert.ok(!ids.includes("ot"));
});

test("রোল গ্রান্ট: doctor, nurse, receptionist, clinic_admin", () => {
  assert.equal(hasPermission("doctor", "ot.view"), true);
  assert.equal(hasPermission("doctor", "ot.manage"), true);
  assert.equal(hasPermission("nurse", "delivery.write"), true);
  assert.equal(hasPermission("nurse", "ot.view"), true);
  assert.equal(hasPermission("nurse", "inpatient.manage"), true);
  assert.equal(hasPermission("receptionist", "inpatient.write"), true);
  assert.equal(hasPermission("receptionist", "inpatient.manage"), false);
});

test("discharge টেমপ্লেট ডিফল্ট নিবন্ধিত", () => {
  const d = getTemplateDefault("discharge");
  assert.equal(d.title, DEFAULT_DISCHARGE_TEMPLATE.title);
  assert.equal(d.paper, "A4");
});

test("normalizeInpatientSettings: ভুল মান নিরাপদ ডিফল্টে ফেরে", () => {
  const s = normalizeInpatientSettings({ bedBillingMode: "invalid", per24hGraceMinutes: -10 });
  assert.equal(s.bedBillingMode, "calendar_night");
  assert.equal(s.per24hGraceMinutes, 0);
  assert.equal(s.requireDiscountDoctor, true);
  assert.ok(s.deliveryPackages.length >= 2);
});
