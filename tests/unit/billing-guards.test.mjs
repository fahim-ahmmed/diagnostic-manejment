import test from "node:test";
import assert from "node:assert/strict";
import { ROLES, hasPermission, moduleOfPermission } from "../../src/lib/permissions.js";
import { NAV_ITEMS, SETTINGS_LINKS, visibleNav, visibleSettingsLinks } from "../../src/lib/nav.config.js";
import { MODULE_KEYS } from "../../src/lib/config/modules.config.js";

const BILLING_PERMS = ["billing.view", "billing.create", "billing.pay", "billing.discount", "billing.cancel", "billing.refund", "billing.print", "billing.reprint"];

test("সব billing.* পারমিশন billing মডিউলের সাথে বাঁধা (মডিউল বন্ধ = ব্লক)", () => {
  for (const p of BILLING_PERMS) {
    assert.equal(moduleOfPermission(p), "billing", p);
  }
});

test("রোল গ্রান্ট: কাউন্টার কর্মী কাজ করতে পারে; বাতিল/রিফান্ড শুধু অ্যাডমিন", () => {
  for (const role of ["receptionist", "cashier"]) {
    for (const p of ["billing.view", "billing.create", "billing.pay", "billing.print", "billing.discount"]) assert.equal(hasPermission(role, p), true, `${role} ${p}`);
    for (const p of ["billing.cancel", "billing.refund"]) assert.equal(hasPermission(role, p), false, `${role} ${p}`);
  }
  assert.equal(hasPermission("cashier", "billing.reprint"), true);
  assert.equal(hasPermission("receptionist", "billing.reprint"), false);
  assert.equal(hasPermission("accountant", "billing.view"), true);
  for (const p of ["billing.create", "billing.pay", "billing.discount", "billing.refund", "billing.cancel"]) assert.equal(hasPermission("accountant", p), false, p);
  for (const p of BILLING_PERMS) assert.equal(hasPermission("clinic_admin", p), true, p);
  for (const role of ["doctor", "lab_tech", "nurse"]) for (const p of BILLING_PERMS) assert.equal(hasPermission(role, p), false, `${role} ${p}`);
});

test("নেভ: বিলিং built এবং billing মডিউল বন্ধ হলে লুকায়", () => {
  assert.equal(NAV_ITEMS.find((i) => i.id === "billing").built, true);
  const all = { modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) };
  assert.ok(visibleNav(all, "cashier").some((i) => i.id === "billing"));
  assert.ok(!visibleNav({ modules: { ...all.modules, billing: false } }, "cashier").some((i) => i.id === "billing"));
  assert.ok(!visibleNav(all, "doctor").some((i) => i.id === "billing"));
});

test("সেটিংস লিংক: ইনভয়েস টেমপ্লেট ও বিলিং নীতি built, শুধু অ্যাডমিন, মডিউল বন্ধে লুকায়", () => {
  const ids = ["invoice-template", "billing"];
  for (const id of ids) assert.equal(SETTINGS_LINKS.find((l) => l.id === id).built, true, id);
  const all = { modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) };
  const seen = visibleSettingsLinks(all, "clinic_admin").map((l) => l.id);
  for (const id of ids) assert.ok(seen.includes(id), id);
  const off = visibleSettingsLinks({ modules: { ...all.modules, billing: false } }, "clinic_admin").map((l) => l.id);
  for (const id of ids) assert.ok(!off.includes(id), id);
  const rec = visibleSettingsLinks(all, "receptionist").map((l) => l.id);
  for (const id of ids) assert.ok(!rec.includes(id), id);
  assert.ok(ROLES.includes("cashier"));
});
