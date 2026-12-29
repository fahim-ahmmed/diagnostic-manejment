import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { loadDueList, loadIncomeExpense } from "@/lib/accounts/service.js";
import { listReconciliations } from "@/lib/accounts/reconciliation-service.js";
import { todayDhaka } from "@/lib/accounts/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/accounts/SubNav.jsx";

export const metadata = { title: "হিসাব ও লাভ-ক্ষতি" };

export default async function AccountsHome() {
  const { clinicId } = await requireClinicPage({ permission: "accounts.view" });
  const today = todayDhaka();
  const [day, month, due, recons] = await Promise.all([
    loadIncomeExpense(clinicId, { from: today, to: today, granularity: "daily" }),
    loadIncomeExpense(clinicId, { from: `${today.slice(0, 7)}-01`, to: today, granularity: "monthly" }),
    loadDueList(clinicId),
    listReconciliations(clinicId, 7),
  ]);
  const d = day.totals;
  const m = month.totals;
  const bad = recons.filter((r) => r.status === "mismatch");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">হিসাব ও লাভ-ক্ষতি</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            নগদ-ভিত্তিক আয়, দৈনিক খরচ, কমিশন পরিশোধ এবং নিট লাভ-ক্ষতির সম্পূর্ণ হিসাব
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-2xs">
            আজ: {formatDateBn(today)}
          </span>
          <Link
            href="/dashboard/accounts/expenses"
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
          >
            + নতুন খরচ
          </Link>
        </div>
      </div>

      <SubNav current="/dashboard/accounts" />

      {bad.length ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
          রিকনসিলিয়েশনে অমিল: {bad.map((r) => formatDateBn(r.date)).join(", ")} ·{" "}
          <Link href="/dashboard/accounts/reconciliation" className="underline">কারণ দিন →</Link>
        </div>
      ) : null}

      {/* এই মাসের ৪টি প্রধান KPI কার্ড */}
      <section>
        <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">এই মাসের হিসাব</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">মোট নিট আয়</p>
            <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">{formatBDT(m.income)}</p>
            <p className="mt-2 text-[11px] font-semibold text-emerald-700">আজ: {formatBDT(d.income)}</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">মোট খরচ</p>
            <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">{formatBDT(m.expense)}</p>
            <p className="mt-2 text-[11px] font-semibold text-slate-500">আজ: {formatBDT(d.expense)}</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">কমিশন পরিশোধ</p>
            <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">{formatBDT(m.commissionPaid)}</p>
            <p className="mt-2 text-[11px] font-semibold text-slate-500">আজ: {formatBDT(d.commissionPaid)}</p>
          </div>

          <div className={`rounded-2xl border p-5 shadow-xs ${m.profit < 0 ? "border-rose-200 bg-rose-50/40" : "border-teal-200 bg-teal-50/30"}`}>
            <p className="text-xs font-semibold text-slate-600">নিট লাভ / ক্ষতি</p>
            <p className={`mt-2 font-mono text-2xl font-extrabold ${m.profit < 0 ? "text-rose-700" : "text-teal-800"}`}>
              {formatBDT(m.profit)}
            </p>
            <p className="mt-2 text-[11px] font-semibold text-slate-600">আজকের লাভ/ক্ষতি: {formatBDT(d.profit)}</p>
          </div>
        </div>
      </section>

      {/* বকেয়া ও রিকনসিলিয়েশন কার্ড */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500">মোট বকেয়া (ইনভয়েস)</p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900">
              {formatBDT(due.totalDue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{toBnDigits(due.count)}টি বকেয়া বিল</p>
          </div>
          <Link
            href="/dashboard/accounts/reports?type=due-list"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-teal-700 hover:bg-teal-50"
          >
            বকেয়া তালিকা →
          </Link>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500">সর্বশেষ রিকনসিলিয়েশন</p>
            <p className="mt-1.5 text-base font-extrabold text-slate-900">
              {recons[0]
                ? `${formatDateBn(recons[0].date)} — ${
                    recons[0].status === "ok"
                      ? "সব ঠিক"
                      : recons[0].status === "resolved"
                      ? "অমিল (কারণসহ)"
                      : "অমিল"
                  }`
                : "এখনো চালানো হয়নি"}
            </p>
            <p className="mt-1 text-xs text-slate-500">দৈনিক ক্যাশ ও ইনভয়েস মিলানো</p>
          </div>
          <Link
            href="/dashboard/accounts/reconciliation"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-teal-700 hover:bg-teal-50"
          >
            রিকনসিলিয়েশন →
          </Link>
        </div>
      </section>
    </div>
  );
}
