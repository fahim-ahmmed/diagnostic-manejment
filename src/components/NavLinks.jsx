"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ICON_PATHS = {
  home: "M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z",
  receipt: "M6 2h12v20l-3-2-3 2-3-2-3 2V2zm3 6h6m-6 4h6m-6 4h4",
  calendar: "M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  flask: "M9 3h6m-5 0v5.5L5.2 17.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.8-2.9L14 8.5V3",
  users: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zm-12 9a6 6 0 0 1 12 0m3-9a3 3 0 1 0 0-6m2 15a5 5 0 0 0-3-4.6",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  box: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 9l8-4.5M12 12v9M12 12L4 7.5",
  doctor: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0M12 14v4m-2-2h4",
  bed: "M3 7v11m18-4v4M3 14h18v-3a3 3 0 0 0-3-3H8a2 2 0 0 0-2 2v4",
  heart: "M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z",
  shield: "M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3zm0 5v6m-3-3h6",
  wallet: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm12 6h2",
  cash: "M3 7h18v10H3V7zm9 2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  percent: "M19 5L5 19M7.5 7.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm9 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  chart: "M4 19h16M7 16v-5m5 5V7m5 9v-8",
  staff: "M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm-6 8a6 6 0 0 1 12 0",
  mail: "M4 6h16v12H4V6zm0 0l8 6 8-6",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-2a7.5 7.5 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3h-6l-.3 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.5 7.5 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7.4 7.4 0 0 0 1.7 1L9 21h6l.3-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5z",
  crown: "M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8l-2 10z",
};

function NavIcon({ name, active }) {
  const d = ICON_PATHS[name] || ICON_PATHS.home;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.2 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 shrink-0 transition ${active ? "text-teal-300" : "text-slate-400 group-hover:text-slate-200"}`}
    >
      <path d={d} />
    </svg>
  );
}

export default function NavLinks({ groups = [], items = [], mobile = false }) {
  const pathname = usePathname();
  const isActive = (href) =>
    href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname.startsWith(`${href}/`);

  if (mobile) {
    return (
      <nav className="flex gap-1.5 overflow-x-auto pb-1">
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                active ? "bg-teal-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex flex-col gap-5">
      {groups.map((g) => {
        const list = items.filter((i) => i.group === g.key);
        if (!list.length) return null;
        return (
          <div key={g.key} className="flex flex-col gap-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {g.label}
            </div>
            {list.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${
                    active
                      ? "bg-teal-500/15 font-semibold text-white ring-1 ring-teal-400/30"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <NavIcon name={item.icon} active={active} />
                  <span className="truncate">{item.label}</span>
                  {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-teal-400" /> : null}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
