import test from "node:test";
import assert from "node:assert/strict";
import { hasPermission, moduleOfPermission } from "../../src/lib/permissions.js";

test("clinic_admin can do anything", () => {
  assert.equal(hasPermission("clinic_admin", "billing.refund"), true);
});

test("receptionist can create bills but not refund or see accounts", () => {
  assert.equal(hasPermission("receptionist", "billing.create"), true);
  assert.equal(hasPermission("receptionist", "billing.refund"), false);
  assert.equal(hasPermission("receptionist", "accounts.view"), false);
});

test("wildcard grants", () => {
  assert.equal(hasPermission("accountant", "accounts.view"), true);
  assert.equal(hasPermission("accountant", "referral.pay"), true);
  assert.equal(hasPermission("accountant", "lab.entry"), false);
});

test("unknown role has nothing", () => {
  assert.equal(hasPermission("nobody", "dashboard.view"), false);
});

test("moduleOfPermission", () => {
  assert.equal(moduleOfPermission("billing.create"), "billing");
  assert.equal(moduleOfPermission("settings.template"), null);
});
