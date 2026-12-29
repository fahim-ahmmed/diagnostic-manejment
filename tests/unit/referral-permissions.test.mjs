import test from "node:test";
import assert from "node:assert/strict";
import { hasPermission } from "../../src/lib/permissions.js";
import { visibleNav, visibleSettingsLinks } from "../../src/lib/nav.config.js";

// ফেজ ৫ যে অনুমতিগুলো ব্যবহার করে সেগুলোর বর্তমান বণ্টন — নতুন গ্রান্ট লাগে না, এই টেস্ট তা প্রমাণ করে।
const grants = {
  clinic_admin: { "referral.view": 1, "referral.manage": 1, "referral.pay": 1, "accounts.view": 1, "accounts.manage": 1, "accounts.cashClose": 1, "settings.manage": 1 },
  accountant: { "referral.view": 1, "referral.manage": 1, "referral.pay": 1, "accounts.view": 1, "accounts.manage": 1, "accounts.cashClose": 1, "settings.manage": 0 },
  cashier: { "referral.view": 0, "referral.pay": 0, "accounts.view": 0, "accounts.manage": 0, "accounts.cashClose": 1 },
  receptionist: { "referral.view": 0, "referral.manage": 0, "accounts.view": 0, "accounts.manage": 0, "accounts.cashClose": 0 },
  doctor: { "referral.view": 0, "accounts.view": 0, "accounts.cashClose": 0 },
};

for (const [role, perms] of Object.entries(grants)) {
  test(`অনুমতি: ${role}`, () => {
    for (const [p, want] of Object.entries(perms)) assert.equal(hasPermission(role, p), !!want, `${role} ${p}`);
  });
}

test("রেফারার পিকার (?active=1): billing.create থাকা রিসেপশনিস্ট/ক্যাশিয়ারও পায়, referral.view ছাড়াই", () => {
  assert.equal(hasPermission("receptionist", "billing.create"), true);
  assert.equal(hasPermission("cashier", "billing.create"), true);
  assert.equal(hasPermission("doctor", "billing.create"), false);
});

test("নেভিগেশন: referral/accounts এখন built; ক্যাশিয়ার শুধু ক্যাশ ক্লোজিং দেখে; মডিউল বন্ধে লুকায়", () => {
  const all = { referral: true, accounts: true, billing: true };
  const ids = (role, modules) => visibleNav({ modules }, role).map((i) => i.id);
  assert.ok(ids("accountant", all).includes("referral"));
  assert.ok(ids("accountant", all).includes("accounts"));
  assert.ok(ids("cashier", all).includes("cash-closing"));
  assert.ok(!ids("cashier", all).includes("accounts"));
  assert.ok(!ids("accountant", { ...all, referral: false }).includes("referral"));
  assert.ok(!ids("accountant", { ...all, accounts: false }).includes("accounts"));
  assert.ok(!ids("accountant", { ...all, accounts: false }).includes("cash-closing"));
  assert.ok(visibleSettingsLinks({ modules: all }, "clinic_admin").some((l) => l.id === "commission"));
  assert.ok(!visibleSettingsLinks({ modules: { ...all, referral: false } }, "clinic_admin").some((l) => l.id === "commission"));
});
