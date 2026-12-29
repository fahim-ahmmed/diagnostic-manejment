// ক্লিনিক পোর্টাল ও প্রতিটা স্টাফের আলাদা লগইন লিংক হেল্পার (Pure)

export const PORTAL_CONFIG = {
  manager: {
    slug: "manager",
    title: "ম্যানেজার পোর্টাল",
    subtitle: "ক্লিনিক অ্যাডমিন লগইন — আপনার ইমেইল ও পাসওয়ার্ড দিন",
    badge: "ম্যানেজার / অ্যাডমিন",
    target: "/dashboard",
    roles: ["clinic_admin"],
    badgeClass: "bg-teal-100 text-teal-900 border-teal-200",
    accentBorder: "border-teal-500",
  },
  frontdesk: {
    slug: "frontdesk",
    title: "ফ্রন্টডেস্ক POS কাউন্টার",
    subtitle: "বিলিং ও রিসেপশন লগইন — আপনার ইমেইল ও পাসওয়ার্ড দিন",
    badge: "ফ্রন্টডেস্ক / বিলিং POS",
    target: "/dashboard/billing/new",
    roles: ["receptionist", "cashier"],
    badgeClass: "bg-sky-100 text-sky-900 border-sky-200",
    accentBorder: "border-sky-500",
  },
  lab: {
    slug: "lab",
    title: "ল্যাব রিপোর্ট পোর্টাল",
    subtitle: "ল্যাব টেকনিশিয়ান লগইন — আপনার ইমেইল ও পাসওয়ার্ড দিন",
    badge: "ল্যাব টেকনিশিয়ান",
    target: "/dashboard/lab",
    roles: ["lab_tech"],
    badgeClass: "bg-violet-100 text-violet-900 border-violet-200",
    accentBorder: "border-violet-500",
  },
  doctor: {
    slug: "doctor",
    title: "ডাক্তার পোর্টাল",
    subtitle: "ডাক্তার লগইন — আপনার ইমেইল ও পাসওয়ার্ড দিন",
    badge: "ডাক্তার",
    target: "/dashboard",
    roles: ["doctor"],
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-200",
    accentBorder: "border-emerald-500",
  },
  accounts: {
    slug: "accounts",
    title: "অ্যাকাউন্টস পোর্টাল",
    subtitle: "হিসাবরক্ষক লগইন — আপনার ইমেইল ও পাসওয়ার্ড দিন",
    badge: "অ্যাকাউন্ট্যান্ট",
    target: "/dashboard/accounts",
    roles: ["accountant"],
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
    accentBorder: "border-amber-500",
  },
  nurse: {
    slug: "nurse",
    title: "নার্স / ভর্তি পোর্টাল",
    subtitle: "ওয়ার্ড ও ভর্তি লগইন — আপনার ইমেইল ও পাসওয়ার্ড দিন",
    badge: "নার্স / ওয়ার্ড",
    target: "/dashboard/inpatient",
    roles: ["nurse"],
    badgeClass: "bg-rose-100 text-rose-900 border-rose-200",
    accentBorder: "border-rose-500",
  },
};

export function roleToPortalSlug(role) {
  switch (role) {
    case "clinic_admin":
      return "manager";
    case "receptionist":
    case "cashier":
      return "frontdesk";
    case "lab_tech":
      return "lab";
    case "doctor":
      return "doctor";
    case "accountant":
      return "accounts";
    case "nurse":
      return "nurse";
    default:
      return "frontdesk";
  }
}

export function roleToTargetPath(role) {
  const slug = roleToPortalSlug(role);
  return PORTAL_CONFIG[slug]?.target || "/dashboard";
}

export function extractOrigin(loginUrl) {
  if (!loginUrl) return "";
  try {
    return new URL(loginUrl).origin;
  } catch {
    return String(loginUrl).replace(/\/login.*$/, "").replace(/\/+$/, "");
  }
}

export function buildPortalUrl(originOrLoginUrl, slug) {
  const origin = extractOrigin(originOrLoginUrl);
  return origin ? `${origin}/login/${slug}` : `/login/${slug}`;
}

export function buildStaffPersonalUrl(originOrLoginUrl, staffId) {
  const origin = extractOrigin(originOrLoginUrl);
  const sid = String(staffId || "").trim();
  if (!sid) return origin ? `${origin}/login` : "/login";
  return origin ? `${origin}/login/staff/${encodeURIComponent(sid)}` : `/login/staff/${encodeURIComponent(sid)}`;
}
