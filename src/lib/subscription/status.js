// সাবস্ক্রিপশনের তালিকা-শ্রেণি ও ফিল্টার (Pure)।
// প্রবেশাধিকারের সিদ্ধান্ত (allowed/grace/expired/suspended) আসে evaluateClinicAccess থেকে; এখানে শুধু দিন গোনা ও গ্রুপ করা।
import { evaluateClinicAccess } from "../tenant/access.js";
import { dhakaDateOf, diffDays, todayDhakaStr } from "./period.js";

export const UPCOMING_DEFAULT_DAYS = 15;

export const SUB_STATE_LABEL = {
  no_expiry: "মেয়াদ নেই",
  ok: "চালু",
  upcoming: "শীঘ্রই শেষ",
  grace: "গ্রেস সময়",
  expired: "মেয়াদ শেষ",
  suspended: "স্থগিত",
  invalid: "অবৈধ",
};

/**
 * ক্লিনিকের সাবস্ক্রিপশন অবস্থা।
 * state: no_expiry | ok | upcoming | grace | expired | suspended | invalid
 * daysLeft: মেয়াদের শেষ দিন পর্যন্ত বাকি দিন (শেষ দিন = ০, পার হলে ঋণাত্মক); মেয়াদ না থাকলে null
 * graceLeft: গ্রেস চলাকালীন বাকি দিন
 */
export function classifySubscription(clinic, now = new Date(), upcomingDays = UPCOMING_DEFAULT_DAYS) {
  const access = evaluateClinicAccess(clinic, now);
  const expiresAt = clinic?.subscription?.expiresAt ? new Date(clinic.subscription.expiresAt) : null;
  const hasExpiry = expiresAt && !Number.isNaN(expiresAt.getTime());
  const today = todayDhakaStr(now);
  const daysLeft = hasExpiry ? diffDays(today, dhakaDateOf(expiresAt)) : null;
  const graceDays = clinic?.subscription?.graceDays ?? 0;

  let state;
  if (access.reason === "suspended") state = "suspended";
  else if (access.reason === "invalid_status" || access.reason === "not_found") state = "invalid";
  else if (access.reason === "expired") state = "expired";
  else if (access.reason === "grace") state = "grace";
  else if (!hasExpiry) state = "no_expiry";
  else if (daysLeft <= upcomingDays) state = "upcoming";
  else state = "ok";

  return {
    state,
    allowed: access.allowed,
    daysLeft,
    graceLeft: state === "grace" && daysLeft !== null ? graceDays + daysLeft : null,
    overdueDays: hasExpiry && daysLeft < 0 ? -daysLeft : 0,
  };
}

export const SUB_FILTERS = ["all", "upcoming", "overdue", "grace", "expired", "suspended", "no_expiry"];

/** "overdue" = মেয়াদ পার হয়েছে (গ্রেস বা বন্ধ), স্থগিত বাদে */
export function matchesFilter(info, filter) {
  switch (filter) {
    case "upcoming": return info.state === "upcoming";
    case "grace": return info.state === "grace";
    case "expired": return info.state === "expired";
    case "overdue": return info.state === "grace" || info.state === "expired";
    case "suspended": return info.state === "suspended";
    case "no_expiry": return info.state === "no_expiry";
    default: return true;
  }
}

/** জরুরি আগে: মেয়াদ-শেষ > গ্রেস > শীঘ্রই শেষ (কম বাকি আগে) > বাকিরা */
const RANK = { expired: 0, grace: 1, upcoming: 2, ok: 3, no_expiry: 4, suspended: 5, invalid: 6 };
export function compareBySubUrgency(a, b) {
  if (RANK[a.state] !== RANK[b.state]) return RANK[a.state] - RANK[b.state];
  return (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9);
}
