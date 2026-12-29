"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/LogoutButton.jsx";

const NAV_GROUPS = [
  {
    title: "ক্লিনিক ব্যবস্থাপনা",
    items: [
      { href: "/super-admin", label: "ক্লিনিক সমূহ", icon: "🏥", exact: true },
      { href: "/super-admin/clinics/new", label: "+ নতুন ক্লিনিক", icon: "➕", exact: true },
    ],
  },
  {
    title: "আয় ও সাবস্ক্রিপশন",
    items: [
      { href: "/super-admin/subscriptions", label: "পেমেন্ট ও আয়", icon: "💳" },
      { href: "/super-admin/notices", label: "নোটিশ সেন্টার", icon: "📢" },
    ],
  },
  {
    title: "প্ল্যাটফর্ম সেটিংস",
    items: [
      { href: "/super-admin/settings", label: "বিকাশ/নগদ ও সাপোর্ট", icon: "⚙️" },
      { href: "/super-admin/password", label: "পাসওয়ার্ড পরিবর্তন", icon: "🔐" },
    ],
  },
];

export default function SuperAdminSidebar({ userName, pendingCount = 0 }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (item) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-950 text-slate-200">
      <div>
        {/* Zen CodeX ব্র্যান্ড হেডার */}
        <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/zencodex-logo.jpg"
            alt="Zen CodeX"
            className="h-11 w-11 rounded-xl border border-slate-700/80 object-cover shadow-md"
          />
          <div className="min-w-0">
            <p className="truncate text-base font-extrabold tracking-tight text-white">Zen CodeX</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-400">
              মাদার কন্ট্রোলার
            </p>
          </div>
        </div>

        {/* মেনু গ্রুপস */}
        <nav className="flex flex-col gap-5 px-3.5 py-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {group.title}
              </p>
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const active = isActive(item);
                  const showBadge = item.href === "/super-admin/subscriptions" && pendingCount > 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                        active
                          ? "bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-sm"
                          : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="text-base leading-none">{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      {showBadge ? (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                          {pendingCount}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* ফুটার প্রোফাইল ও লগআউট */}
      <div className="border-t border-slate-800/80 p-4">
        <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-slate-900 px-3 py-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/20 text-xs font-bold text-teal-300">
            SA
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">{userName}</p>
            <p className="text-[11px] text-slate-400">Super Admin</p>
          </div>
        </div>
        <div className="w-full [&_button]:w-full">
          <LogoutButton />
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* মোবাইল টপ বার */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/zencodex-logo.jpg" alt="Zen CodeX" className="h-8 w-8 rounded-lg object-cover" />
          <span className="text-sm font-bold">Zen CodeX · মাদার কন্ট্রোলার</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200"
        >
          {open ? "বন্ধ" : "মেনু"}
        </button>
      </div>

      {/* মোবাইল ড্রয়ার */}
      {open ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 shadow-xl">{SidebarContent}</div>
          <button
            type="button"
            aria-label="close"
            onClick={() => setOpen(false)}
            className="flex-1 bg-black/50"
          />
        </div>
      ) : null}

      {/* ডেস্কটপ স্থায়ী বাম সাইডবার */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-slate-800">
        {SidebarContent}
      </aside>
    </>
  );
}
