// সাবস্ক্রিপশন তালিকার সারি তৈরি, ফিল্টার, সাজানো, পেজিং (Pure)।
import { classifySubscription, compareBySubUrgency, matchesFilter, SUB_FILTERS } from "./status.js";

export const SUB_PAGE_SIZE = 25;

function s(v) { return String(v ?? "").toLowerCase(); }

/**
 * clinics: serializeClinic এর ফলাফল (id, name, slug, customDomain, status, plan, subscription{expiresAt, graceDays})
 * paymentSummary: { [clinicId]: { last: payment|null, total: number, count: number } }
 */
export function buildSubscriptionRows(clinics, paymentSummary = {}, { filter = "all", q = "", upcomingDays = 15, page = 1, pageSize = SUB_PAGE_SIZE, now = new Date() } = {}) {
  const f = SUB_FILTERS.includes(filter) ? filter : "all";
  const needle = s(q).trim();

  const all = clinics.map((c) => {
    const info = classifySubscription(c, now, upcomingDays);
    const sum = paymentSummary[c.id] || { last: null, total: 0, count: 0 };
    return { clinic: c, info, state: info.state, daysLeft: info.daysLeft, payments: sum };
  });

  const counts = Object.fromEntries(SUB_FILTERS.map((k) => [k, 0]));
  for (const r of all) {
    for (const k of SUB_FILTERS) if (matchesFilter(r.info, k)) counts[k] += 1;
  }

  const filtered = all
    .filter((r) => matchesFilter(r.info, f))
    .filter((r) => !needle || [r.clinic.name, r.clinic.slug, r.clinic.customDomain].some((x) => s(x).includes(needle)))
    .sort((a, b) => compareBySubUrgency(a, b) || s(a.clinic.name).localeCompare(s(b.clinic.name)));

  const total = filtered.length;
  const pages = Math.max(Math.ceil(total / pageSize), 1);
  const p = Math.min(Math.max(Number(page) || 1, 1), pages);
  return { rows: filtered.slice((p - 1) * pageSize, p * pageSize), counts, total, page: p, pages, filter: f };
}
