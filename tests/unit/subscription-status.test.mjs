import test from "node:test";
import assert from "node:assert/strict";
import { classifySubscription, matchesFilter, compareBySubUrgency } from "../../src/lib/subscription/status.js";
import { endOfDayDhaka } from "../../src/lib/subscription/period.js";

const now = new Date("2026-12-06T04:00:00Z"); // ঢাকা ২০২৬-১২-০৬
const mk = (status, exp, grace = 7) => ({ status, subscription: { expiresAt: exp ? endOfDayDhaka(exp) : undefined, graceDays: grace } });

test("মেয়াদ নেই", () => {
  assert.equal(classifySubscription(mk("active", null), now).state, "no_expiry");
});
test("অনেক দিন বাকি = ok, ১৫ দিনের মধ্যে = upcoming", () => {
  assert.equal(classifySubscription(mk("active", "2027-03-01"), now).state, "ok");
  const u = classifySubscription(mk("active", "2026-12-20"), now);
  assert.equal(u.state, "upcoming");
  assert.equal(u.daysLeft, 14);
});
test("শেষ দিন নিজেও চালু (daysLeft=0)", () => {
  const r = classifySubscription(mk("active", "2026-12-06"), now);
  assert.equal(r.state, "upcoming");
  assert.equal(r.daysLeft, 0);
  assert.equal(r.allowed, true);
});
test("গ্রেস ও মেয়াদ-শেষ, access.js এর সাথে সামঞ্জস্য", () => {
  const g = classifySubscription(mk("active", "2026-12-03", 7), now);
  assert.equal(g.state, "grace");
  assert.equal(g.overdueDays, 3);
  assert.equal(g.graceLeft, 4);
  assert.equal(g.allowed, true);
  const e = classifySubscription(mk("active", "2026-11-20", 7), now);
  assert.equal(e.state, "expired");
  assert.equal(e.allowed, false);
});
test("স্থগিত সবার আগে", () => {
  assert.equal(classifySubscription(mk("suspended", "2027-12-01"), now).state, "suspended");
});
test("ফিল্টার", () => {
  const info = (s) => ({ state: s });
  assert.ok(matchesFilter(info("grace"), "overdue"));
  assert.ok(matchesFilter(info("expired"), "overdue"));
  assert.ok(!matchesFilter(info("suspended"), "overdue"));
  assert.ok(matchesFilter(info("upcoming"), "upcoming"));
  assert.ok(!matchesFilter(info("ok"), "upcoming"));
  assert.ok(matchesFilter(info("ok"), "all"));
});
test("জরুরি ক্রম", () => {
  const list = [
    { state: "ok", daysLeft: 90 }, { state: "upcoming", daysLeft: 3 }, { state: "expired", daysLeft: -30 },
    { state: "grace", daysLeft: -2 }, { state: "upcoming", daysLeft: 1 },
  ].sort(compareBySubUrgency);
  assert.deepEqual(list.map((x) => x.state), ["expired", "grace", "upcoming", "upcoming", "ok"]);
  assert.equal(list[2].daysLeft, 1);
});
