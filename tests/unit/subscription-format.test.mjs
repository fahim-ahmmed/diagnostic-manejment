import test from "node:test";
import assert from "node:assert/strict";
import { expiryLabel, daysLabel } from "../../src/lib/subscription/format.js";
import { endOfDayDhaka } from "../../src/lib/subscription/period.js";

test("মেয়াদের লেখা বাংলা সংখ্যায়, ঢাকার তারিখে", () => {
  assert.equal(expiryLabel(endOfDayDhaka("2026-12-31")), "৩১/১২/২০২৬");
  assert.equal(expiryLabel(null), "মেয়াদ নেই");
});
test("দিনের লেখা", () => {
  assert.equal(daysLabel({ daysLeft: 5 }), "৫ দিন বাকি");
  assert.equal(daysLabel({ daysLeft: 0 }), "আজ শেষ দিন");
  assert.equal(daysLabel({ daysLeft: -3 }), "৩ দিন আগে শেষ");
  assert.equal(daysLabel({ daysLeft: null }), "-");
});
