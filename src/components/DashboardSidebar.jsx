"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/LogoutButton.jsx";
import { useLang } from "@/components/LanguageProvider.jsx";
import { ROLE_LABELS } from "@/lib/permissions.js";
import { toBnDigits } from "@/lib/money.js";

function NavIcon({ name, className = "h-[18px] w-[18px] shrink-0" }) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
  };
  switch (name) {
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...props}>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20" />
        </svg>
      );
    case "receipt":
      return (
        <svg {...props}>
          <path d="M4 3v18l3-2 3 2 2-2 2 2 3-2 3 2V3z" />
          <path d="M8 8h8M8 12h6" />
        </svg>
      );
    case "dollar":
      return (
        <svg {...props}>
          <path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );
    case "flask":
      return (
        <svg {...props}>
          <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
          <path d="M8.5 14h7" />
        </svg>
      );
    case "package":
      return (
        <svg {...props}>
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
        </svg>
      );
    case "doctor":
      return (
        <svg {...props}>
          <circle cx="12" cy="7" r="4" />
          <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
        </svg>
      );
    case "bed":
      return (
        <svg {...props}>
          <path d="M3 7v11M21 18v-5a3 3 0 0 0-3-3H3M3 14h18" />
          <circle cx="7.5" cy="10.5" r="1.5" />
        </svg>
      );
    case "printer":
      return (
        <svg {...props}>
          <path d="M6 9V3h12v6" />
          <rect x="4" y="9" width="16" height="8" rx="2" />
          <path d="M6 14h12v7H6z" />
        </svg>
      );
    case "globe":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 20a6 6 0 0 1 12 0" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M16 14.5a4.5 4.5 0 0 1 5 4.5" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3z" />
          <path d="M9.5 12l2 2 3.5-3.5" />
        </svg>
      );
    case "crown":
      return (
        <svg {...props}>
          <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z" />
        </svg>
      );
    case "pos":
      return (
        <svg {...props}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 7h8M8 11h8M8 15h4" />
        </svg>
      );
    case "due":
      return (
        <svg {...props}>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M15 12h3M6 12h5" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M8 2v4M16 2v4M3 10h18" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 12.5l2.5 2.5 4.5-5" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="4" />
        </svg>
      );
  }
}

const MANAGER_GROUPS = [
  {
    title: "মূল প্যানেল",
    items: [
      { href: "/dashboard", label: "ড্যাশবোর্ড", icon: "grid", exact: true },
      { href: "/dashboard/accounts", label: "হিসাব ও লাভ-ক্ষতি", icon: "wallet", exact: true },
      { href: "/dashboard/accounts/expenses", label: "দৈনিক খরচ (Expense)", icon: "receipt" },
      { href: "/dashboard/referral", label: "ডাক্তার ও রেফারেল কমিশন", icon: "dollar" },
    ],
  },
  {
    title: "সেন্টার সেটআপ",
    items: [
      { href: "/dashboard/tests", label: "টেস্ট ও মূল্য তালিকা", icon: "flask" },
      { href: "/dashboard/packages", label: "হেলথ প্যাকেজ", icon: "package" },
      { href: "/dashboard/doctors", label: "ডাক্তার ও সময়সূচি", icon: "doctor" },
      { href: "/dashboard/inpatient/wards", label: "রুম, কেবিন ও বেড", icon: "bed" },
      { href: "/dashboard/settings", label: "লোগো ও প্রিন্ট প্যাড", icon: "printer", exact: true },
      { href: "/dashboard/settings/website", label: "পাবলিক ওয়েবসাইট", icon: "globe", premiumTag: true },
    ],
  },
  {
    title: "ব্যবস্থাপনা ও নিরাপত্তা",
    items: [
      { href: "/dashboard/staff", label: "স্টাফ অ্যাকাউন্ট", icon: "users" },
      { href: "/dashboard/audit", label: "অডিট লগ (সিকিউরিটি)", icon: "shield" },
      { href: "/dashboard/subscription", label: "সাবস্ক্রিপশন", icon: "crown" },
    ],
  },
];

const FRONTDESK_GROUPS = [
  {
    title: "বিলিং ও ক্যাশ",
    items: [
      { href: "/dashboard/billing/new", label: "টেস্টের বিলিং (POS)", icon: "pos", exact: true },
      { href: "/dashboard/billing", label: "মোট বিল ও টেস্ট লিস্ট", icon: "receipt", exact: true },
      { href: "/dashboard/billing/due", label: "ডিউ কালেকশন", icon: "due", exact: true, showDueBadge: true },
      { href: "/dashboard/accounts/cash-closing", label: "ক্যাশ ক্লোজিং", icon: "wallet", exact: true },
    ],
  },
  {
    title: "রোগী ও রিপোর্ট",
    items: [
      { href: "/dashboard/appointments", label: "ডাক্তার সিরিয়াল বুক", icon: "calendar" },
      { href: "/dashboard/lab", label: "রিপোর্ট প্রিন্ট ও খোঁজা", icon: "printer" },
      { href: "/dashboard/inpatient", label: "কেবিন বুকিং", icon: "bed" },
    ],
  },
  {
    title: "প্ল্যান",
    items: [
      { href: "/dashboard/subscription", label: "সাবস্ক্রিপশন", icon: "crown" },
    ],
  },
];

const LAB_GROUPS = [
  {
    title: "ল্যাব অপারেশন",
    items: [
      { href: "/dashboard/lab", label: "ল্যাব ওয়ার্কলিস্ট", icon: "grid", exact: true },
      { href: "/dashboard/lab/new", label: "নতুন ল্যাব অর্ডার", icon: "flask" },
      { href: "/dashboard/lab/verify", label: "রিপোর্ট যাচাই", icon: "check" },
      { href: "/dashboard/lab/templates", label: "রিপোর্ট টেমপ্লেট", icon: "printer" },
    ],
  },
];

function getTheme(role) {
  if (role === "receptionist" || role === "cashier") {
    return {
      isFrontdesk: true,
      panelLabel: "ফ্রন্টডেস্ক কাউন্টার",
      sidebarWidth: "lg:w-72",
      drawerWidth: "w-72",
      sidebarBg: "bg-gradient-to-b from-[#0b2c52] via-[#092444] to-[#061830] text-blue-50",
      borderColor: "border-blue-900/70",
      mobileBarBg: "bg-[#0b2c52] border-blue-900 text-white",
      mobileBtn: "border-cyan-300/30 bg-white/10 text-white",
      logoBg: "bg-[#00b4d8] text-white",
      roleText: "text-cyan-300",
      groupTitle: "text-blue-300/60",
      itemClass: "px-3.5 py-2.5 text-[14px] font-semibold",
      activeItem: "bg-[#00b4d8] text-white shadow-md shadow-cyan-950/30",
      idleItem: "text-blue-100/85 hover:bg-white/10 hover:text-white",
    };
  }
  if (role === "lab_tech") {
    return {
      isFrontdesk: false,
      panelLabel: "ল্যাব অপারেশন",
      sidebarWidth: "lg:w-64",
      drawerWidth: "w-64",
      sidebarBg: "bg-[#2e1065] text-violet-100",
      borderColor: "border-violet-900/80",
      mobileBarBg: "bg-[#2e1065] border-violet-900 text-white",
      mobileBtn: "border-white/20 bg-white/10 text-white",
      logoBg: "bg-violet-500 text-white",
      roleText: "text-violet-300",
      groupTitle: "text-violet-300/60",
      itemClass: "px-3 py-2 text-[13px] font-semibold",
      activeItem: "bg-white/15 text-white shadow-xs",
      idleItem: "text-violet-200/85 hover:bg-white/10 hover:text-white",
    };
  }
  return {
    isFrontdesk: false,
    panelLabel: "ম্যানেজার এক্সিকিউটিভ",
    sidebarWidth: "lg:w-64",
    drawerWidth: "w-64",
    sidebarBg: "bg-[#0f172a] text-slate-200",
    borderColor: "border-slate-800/90",
    mobileBarBg: "bg-[#0f172a] border-slate-800 text-white",
    mobileBtn: "border-slate-700 bg-slate-800 text-white",
    logoBg: "bg-teal-600 text-white",
    roleText: "text-teal-400",
    groupTitle: "text-slate-500",
    itemClass: "px-3 py-2 text-[13px] font-medium",
    activeItem: "bg-teal-600 text-white font-semibold shadow-sm shadow-teal-950/40",
    idleItem: "text-slate-300 hover:bg-slate-800/80 hover:text-white",
  };
}

export default function DashboardSidebar({
  clinicName,
  userName,
  userEmail,
  role,
  clinicPlan = "basic",
  dueCount = 0,
  fallbackItems = [],
}) {
  const pathname = usePathname() || "/dashboard";
  const [open, setOpen] = useState(false);
  const { lang, setLang } = useLang();

  const theme = getTheme(role);
  const isPremium = clinicPlan === "premium";

  const groups =
    role === "clinic_admin"
      ? MANAGER_GROUPS
      : role === "receptionist" || role === "cashier"
      ? FRONTDESK_GROUPS
      : role === "lab_tech"
      ? LAB_GROUPS
      : [{ title: "মেনু", items: fallbackItems.map((it) => ({ ...it, icon: "grid" })) }];

  function isActive(item) {
    if (item.exact) return pathname === item.href;
    if (item.href === "/dashboard") return pathname === "/dashboard";
    return pathname === item.href || pathname.startsWith(item.href + "/");
  }

  const userInit = (userName || "U").trim().charAt(0).toUpperCase();

  const navContent = (
    <div className="flex h-full flex-col">
      {/* ক্লিনিক লোগো ও মেডিকেল ক্রস ব্র্যান্ড হেডার (ইমেজের মতো) */}
      <div className={`flex items-center gap-3 border-b ${theme.borderColor} px-4 py-4`}>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${theme.logoBg}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
          </svg>
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold tracking-tight text-white">{clinicName}</p>
          <p className={`truncate text-[10px] font-bold uppercase tracking-wider ${theme.roleText}`}>
            {theme.panelLabel}
          </p>
        </div>
      </div>

      {/* নেভিগেশন মেনু */}
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <div className="flex flex-col gap-4">
          {groups.map((grp) => (
            <div key={grp.title}>
              <p className={`mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider ${theme.groupTitle}`}>
                {grp.title}
              </p>
              <div className="flex flex-col gap-0.5">
                {grp.items.map((item) => {
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center justify-between gap-2 rounded-xl transition ${theme.itemClass} ${
                        active ? theme.activeItem : theme.idleItem
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <NavIcon name={item.icon} />
                        <span className="truncate">{item.label}</span>
                      </span>

                      {item.showDueBadge && dueCount > 0 ? (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
                          {toBnDigits(dueCount)}
                        </span>
                      ) : item.premiumTag && !isPremium ? (
                        <span
                          data-no-translate="true"
                          className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-amber-300 border border-amber-400/30"
                        >
                          PRO
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {/* নিচে বামে ইন-সাইডবার বাংলা | EN সুইচার + প্রোফাইল ও লগআউট (কখনো কাটবে না) */}
      <div className={`border-t ${theme.borderColor} px-3.5 py-3`}>
        <div className="mb-3 flex items-center justify-between">
          <div
            data-no-translate="true"
            className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-white/5 p-0.5"
            aria-label="Language Switcher"
          >
            <button
              type="button"
              onClick={() => setLang("bn")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                lang === "bn" ? "bg-white text-slate-900 shadow-xs" : "text-slate-300 hover:text-white"
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                lang === "en" ? "bg-white text-slate-900 shadow-xs" : "text-slate-300 hover:text-white"
              }`}
            >
              EN
            </button>
          </div>

          <Link
            href="/dashboard/account/password"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            পাসওয়ার্ড
          </Link>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-extrabold text-white">
              {userInit}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{userName}</p>
              <p className="truncate text-[10px] text-slate-400">{ROLE_LABELS[role] || userEmail}</p>
            </div>
          </div>
          <div className="shrink-0">
            <LogoutButton />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* মোবাইল টপ বার */}
      <div className={`no-print sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:hidden ${theme.mobileBarBg}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${theme.logoBg}`}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
            </svg>
          </div>
          <span className="truncate text-sm font-bold text-white">{clinicName}</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${theme.mobileBtn}`}
        >
          মেনু ☰
        </button>
      </div>

      {/* ডেস্কটপ ফিক্সড সাইডবার */}
      <aside className={`no-print fixed inset-y-0 left-0 z-30 hidden border-r lg:block ${theme.sidebarWidth} ${theme.sidebarBg} ${theme.borderColor}`}>
        {navContent}
      </aside>

      {/* মোবাইল ড্রয়ার */}
      {open ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setOpen(false)} />
          <div className={`relative z-10 h-full ${theme.drawerWidth} ${theme.sidebarBg} shadow-2xl`}>
            {navContent}
          </div>
        </div>
      ) : null}
    </>
  );
}
