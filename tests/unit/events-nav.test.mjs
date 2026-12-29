import test from "node:test";
import assert from "node:assert/strict";
import { on, emit, __resetEvents } from "../../src/lib/events/index.js";
import { NAV_ITEMS, SETTINGS_LINKS, visibleNav, visibleSettingsLinks } from "../../src/lib/nav.config.js";
import { MODULE_KEYS } from "../../src/lib/config/modules.config.js";
import { moduleOfPermission } from "../../src/lib/permissions.js";

// register.js এ এখন মডিউলের (mongoose-নির্ভর) হ্যান্ডলার আছে; ইউনিট টেস্টে সেগুলো লোড না করে ইভেন্ট বাসের লজিক যাচাই হয়
function resetWithoutRegistered() {
  __resetEvents();
  globalThis.__eventsRegistered = true;
}

test("ইভেন্ট: হ্যান্ডলার চলে, একটা ফেইল করলে বাকিগুলো চলে", async () => {
  resetWithoutRegistered();
  const calls = [];
  const origError = console.error;
  console.error = () => {};
  on("x.happened", async (p) => { calls.push(["a", p.n]); });
  on("x.happened", () => { throw new Error("boom"); });
  on("x.happened", (p) => { calls.push(["c", p.n]); });
  await emit("x.happened", { n: 1 });
  console.error = origError;
  assert.deepEqual(calls, [["a", 1], ["c", 1]]);
});

test("ইভেন্ট: হ্যান্ডলার ছাড়া emit নিরাপদ, একই হ্যান্ডলার দুবার বসে না", async () => {
  resetWithoutRegistered();
  await emit("nobody.listens", {});
  let n = 0;
  const h = () => { n++; };
  on("y", h);
  on("y", h);
  await emit("y", {});
  assert.equal(n, 1);
});

const all = Object.fromEntries(MODULE_KEYS.map((k) => [k, true]));
const clinicAll = { modules: all };

test("নেভ: শুধু built আইটেম দেখায়", () => {
  const items = visibleNav(clinicAll, "clinic_admin");
  assert.ok(items.length > 0);
  assert.ok(items.every((i) => i.built));
  assert.ok(items.some((i) => i.id === "billing")); // ফেজ ৪: billing এখন built: true
  assert.ok(items.some((i) => i.id === "inpatient")); // ফেজ ৮: inpatient এখন built: true
  assert.ok(items.some((i) => i.id === "staff")); // ফেজ ৯: staff এখন built: true
});

test("নেভ: মডিউল বন্ধ হলে লুকায়", () => {
  const noTests = { modules: { ...all, tests: false, opd: false } };
  const ids = visibleNav(noTests, "clinic_admin").map((i) => i.id);
  assert.ok(!ids.includes("tests"));
  assert.ok(!ids.includes("packages"));
  assert.ok(!ids.includes("appointments"));
  assert.ok(ids.includes("patients"));
});

test("নেভ: রোল অনুযায়ী", () => {
  const ids = visibleNav(clinicAll, "receptionist").map((i) => i.id);
  assert.ok(ids.includes("appointments"));
  assert.ok(!ids.includes("settings"));
  const labTech = visibleNav(clinicAll, "lab_tech").map((i) => i.id);
  assert.ok(!labTech.includes("appointments"));
});

test("নেভ: ঘোষণা ঠিক আছে (অনন্য id/href, মডিউল key বৈধ, পারমিশন prefix মেলে)", () => {
  for (const list of [NAV_ITEMS, SETTINGS_LINKS]) {
    const ids = list.map((i) => i.id);
    const hrefs = list.map((i) => i.href);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(hrefs).size, hrefs.length);
    for (const i of list) {
      if (i.module) assert.ok(MODULE_KEYS.includes(i.module), `${i.id}: ${i.module}`);
      const permModule = moduleOfPermission(i.permission);
      if (permModule && i.module) assert.equal(permModule, i.module, i.id);
    }
  }
});

test("সেটিংস লিংক: মডিউল অনুযায়ী (built হলে)", () => {
  assert.equal(visibleSettingsLinks(clinicAll, "clinic_admin").length, SETTINGS_LINKS.filter((l) => l.built).length);
});
