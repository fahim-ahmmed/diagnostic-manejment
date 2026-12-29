import test from "node:test";
import assert from "node:assert/strict";
import { buildSubscriptionRows } from "../../src/lib/subscription/rows.js";
import { endOfDayDhaka } from "../../src/lib/subscription/period.js";

const now = new Date("2026-12-06T04:00:00Z");
const clinic = (id, name, status, exp, grace = 7) => ({
  id, name, slug: name.toLowerCase(), customDomain: "", status, plan: "basic",
  subscription: { expiresAt: exp ? endOfDayDhaka(exp) : null, graceDays: grace },
});
const clinics = [
  clinic("1", "Alpha", "active", "2027-06-01"),
  clinic("2", "Bravo", "active", "2026-12-10"),
  clinic("3", "Charlie", "active", "2026-12-02"), // গ্রেস
  clinic("4", "Delta", "active", "2026-10-01"),   // মেয়াদ শেষ
  clinic("5", "Echo", "suspended", "2027-01-01"),
  clinic("6", "Foxtrot", "trial", null),
];

test("গণনা ও ফিল্টার", () => {
  const r = buildSubscriptionRows(clinics, {}, { now });
  assert.equal(r.counts.all, 6);
  assert.equal(r.counts.upcoming, 1);
  assert.equal(r.counts.grace, 1);
  assert.equal(r.counts.expired, 1);
  assert.equal(r.counts.overdue, 2);
  assert.equal(r.counts.suspended, 1);
  assert.equal(r.counts.no_expiry, 1);
  const od = buildSubscriptionRows(clinics, {}, { now, filter: "overdue" });
  assert.deepEqual(od.rows.map((x) => x.clinic.name), ["Delta", "Charlie"]); // মেয়াদ-শেষ আগে
});

test("upcomingDays বদলালে ফল বদলায়", () => {
  const r = buildSubscriptionRows(clinics, {}, { now, filter: "upcoming", upcomingDays: 3 });
  assert.equal(r.total, 0);
  const r2 = buildSubscriptionRows(clinics, {}, { now, filter: "upcoming", upcomingDays: 200 });
  assert.equal(r2.total, 2);
});

test("সার্চ ও পেজিং", () => {
  assert.equal(buildSubscriptionRows(clinics, {}, { now, q: "ALP" }).total, 1);
  const many = Array.from({ length: 60 }, (_, i) => clinic(String(i), `C${String(i).padStart(2, "0")}`, "active", "2027-06-01"));
  const p2 = buildSubscriptionRows(many, {}, { now, page: 2, pageSize: 25 });
  assert.equal(p2.rows.length, 25);
  assert.equal(p2.pages, 3);
  const pLast = buildSubscriptionRows(many, {}, { now, page: 99, pageSize: 25 });
  assert.equal(pLast.page, 3);
  assert.equal(pLast.rows.length, 10);
});

test("পেমেন্ট সারাংশ যুক্ত হয়", () => {
  const r = buildSubscriptionRows(clinics, { "1": { last: { amount: 500000 }, total: 500000, count: 1 } }, { now, q: "alpha" });
  assert.equal(r.rows[0].payments.total, 500000);
  assert.equal(buildSubscriptionRows(clinics, {}, { now, q: "alpha" }).rows[0].payments.count, 0);
});
