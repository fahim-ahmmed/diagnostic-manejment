import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Invoice from "@/lib/models/Invoice.js";
import { visibleNav } from "@/lib/nav.config.js";
import { toBnDigits } from "@/lib/money.js";
import DashboardSidebar from "@/components/DashboardSidebar.jsx";

export default async function DashboardLayout({ children }) {
  const { clinicId, clinic, user, access, role } = await requireClinicPage();
  const fallbackItems = visibleNav(clinic, role).map(({ href, label }) => ({ href, label }));

  const isFrontdesk = role === "receptionist" || role === "cashier";
  const isLab = role === "lab_tech";
  const isManager = role === "clinic_admin";
  const isPremium = clinic.plan === "premium";

  let dueCount = 0;
  if (isFrontdesk) {
    try {
      await connectDB();
      dueCount = await scoped(Invoice, clinicId).countDocuments({ status: "active", due: { $gt: 0 } });
    } catch {
      dueCount = 0;
    }
  }

  const pageBg = isLab ? "bg-white" : "bg-[#F4F7FA]";
  const userInit = (user.name || "U").trim().charAt(0).toUpperCase();

  return (
    <div className={`min-h-screen ${pageBg}`}>
      <DashboardSidebar
        clinicName={clinic.name}
        userName={user.name || "স্টাফ"}
        userEmail={user.email || ""}
        role={role}
        clinicPlan={clinic.plan || "basic"}
        dueCount={dueCount}
        fallbackItems={fallbackItems}
      />

      <main className={isFrontdesk ? "lg:pl-72" : "lg:pl-64"}>
        {access.reason === "grace" ? (
          <p className="no-print bg-amber-100 px-6 py-2 text-center text-xs font-bold text-amber-900">
            সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে। গ্রেস সময় শেষ হলে সেবা বন্ধ হয়ে যাবে, দ্রুত নবায়ন করুন।
          </p>
        ) : null}

        <header className="no-print sticky top-0 z-20 hidden items-center justify-between border-b border-slate-200/90 bg-white/95 px-6 py-3 backdrop-blur-md lg:flex">
          {isFrontdesk ? (
            <>
              <div>
                <p className="text-[11px] font-semibold text-slate-400">POS বিলিং / নতুন ডায়াগনস্টিক ইনভয়েস</p>
                <p className="text-sm font-extrabold text-slate-900">{clinic.name}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  সার্ভার অনলাইন
                </span>
                <Link
                  href="/dashboard/billing/due"
                  className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <span>ডিউ কালেকশন</span>
                  {dueCount > 0 ? (
                    <span className="rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                      {toBnDigits(dueCount)}
                    </span>
                  ) : null}
                </Link>
                <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0b2c52] text-xs font-extrabold text-white">
                    {userInit}
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-bold text-slate-900">{user.name || "স্টাফ"}</p>
                    <p className="text-[10px] text-slate-400">কাউন্টার প্যানেল</p>
                  </div>
                </div>
              </div>
            </>
          ) : isLab ? (
            <>
              <div className="text-xs font-semibold text-slate-500">
                ল্যাব অপারেশন / <b className="text-slate-900">ল্যাব ওয়ার্কলিস্ট</b>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href="/dashboard/lab/new"
                  className="rounded-xl bg-[#2e1065] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-violet-900"
                >
                  + নতুন ল্যাব অর্ডার
                </Link>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2e1065] text-xs font-extrabold text-white">
                  {userInit}
                </span>
              </div>
            </>
          ) : isManager ? (
            <>
              <Link
                href="/dashboard/tests"
                className="flex w-72 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs text-slate-400 transition hover:border-slate-300 hover:text-slate-600"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <span>টেস্ট, ডাক্তার বা বিল খুঁজুন...</span>
              </Link>
              <div className="flex items-center gap-3">
                {isPremium ? (
                  <Link
                    href="/dashboard/settings/website"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-teal-600" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                    </svg>
                    <span>পাবলিক ওয়েবসাইট</span>
                  </Link>
                ) : null}
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-xs font-extrabold text-white">
                  {userInit}
                </span>
              </div>
            </>
          ) : null}
        </header>

        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-7">{children}</div>
      </main>
    </div>
  );
}
