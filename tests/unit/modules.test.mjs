import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeModules, findMissingDependencies, enableWithDependencies,
  disableWithDependents, MODULE_KEYS,
} from "../../src/lib/config/modules.config.js";
import { modulesForPlan, PLANS } from "../../src/lib/config/plans.config.js";

test("normalizeModules drops unknown keys and fills booleans", () => {
  const m = normalizeModules({ billing: true, hack: true, lab: "yes" });
  assert.equal(m.billing, true);
  assert.equal(m.lab, false);
  assert.equal("hack" in m, false);
  assert.equal(Object.keys(m).length, MODULE_KEYS.length);
});

test("findMissingDependencies detects lab without billing/tests", () => {
  const problems = findMissingDependencies(normalizeModules({ lab: true }));
  assert.equal(problems.length, 1);
  assert.deepEqual(problems[0].missing.sort(), ["billing", "tests"]);
});

test("enableWithDependencies enables chain", () => {
  const m = enableWithDependencies({}, "delivery");
  assert.equal(m.delivery && m.inpatient && m.billing, true);
  assert.equal(findMissingDependencies(m).length, 0);
});

test("disableWithDependents cascades", () => {
  const all = normalizeModules(Object.fromEntries(MODULE_KEYS.map((k) => [k, true])));
  const m = disableWithDependents(all, "billing");
  for (const k of ["billing", "referral", "lab", "accounts", "inpatient", "delivery", "ot"]) {
    assert.equal(m[k], false, k);
  }
  assert.equal(m.sms, true);
  assert.equal(findMissingDependencies(m).length, 0);
});

test("every plan preset has valid dependencies", () => {
  for (const plan of Object.keys(PLANS)) {
    for (const hospital of [false, true]) {
      assert.equal(findMissingDependencies(modulesForPlan(plan, { hospital })).length, 0, `${plan}/${hospital}`);
    }
  }
});

test("basic plan is opd + tests + billing only", () => {
  const m = modulesForPlan("basic");
  assert.deepEqual(Object.keys(m).filter((k) => m[k]).sort(), ["billing", "opd", "tests"]);
});
