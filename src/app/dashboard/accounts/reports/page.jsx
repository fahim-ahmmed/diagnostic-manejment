import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { loadDueList, loadIncomeExpense, loadProfitLoss, loadReferrerPayables } from "@/lib/accounts/service.js";
import { isValidDateString, normalizeRange, todayDhaka, GRANULARITIES } from "@/lib/accounts/dates.js";
import { METHOD_LABELS } from "@/lib/accounts/categories.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/accounts/SubNav.jsx";

export const metadata = { title: "হিসাবের রিপোর্ট" };
const input = "rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary";
const GRAN_LABEL = { daily: "দৈনিক", monthly: "মাসিক", yearly: "বার্ষিক" };

function defaults(g) {
  const today = todayDhaka();
  const y = Number(today.slice(0, 4));
  if (g === "yearly") return { defaultFrom: `${y - 4}-01-01`, defaultTo: today };
  if (g === "monthly") return { defaultFrom: `${y}-01-01`, defaultTo: today };
  return { defaultFrom: `${today.slice(0, 7)}-01`, defaultTo: today };
}

export default async function ReportsPage({ searchParams }) {
  const { clinicId, clinic, role } = await requireClinicPage({ permission: "accounts.view" });
  const referralOn = clinic.modules?.referral === true && hasPermission(role, "referral.view");
  const sp = await searchParams;
  const tabs = [
    { id: "income-expense", label: "আয়-ব্যয়" },
    { id: "profit-loss", label: "লাভ-ক্ষতি" },
    { id: "due-list", label: "বকেয়া তালিকা" },
    ...(referralOn ? [{ id: "referrer-payables", label: "রেফারার প্রাপ্য" }] : []),
  ];
  const type = tabs.some((t) => t.id === sp?.type) ? sp.type : "income-expense";
  const granularity = GRANULARITIES.includes(sp?.granularity) ? sp.granularity : "monthly";
  const range = normalizeRange({ from: isValidDateString(sp?.from) ? sp.from : undefined, to: isValidDateString(sp?.to) ? sp.to : undefined }, defaults(granularity));
  const { from, to } = range.ok ? range : { from: defaults(granularity).defaultFrom, to: defaults(granularity).defaultTo };
  const csv = `/api/v1/reports/${type}?${new URLSearchParams({ from, to, granularity, format: "csv" })}`;

  let body = null;
  if (type === "income-expense") {
    const r = await loadIncomeExpense(clinicId, { from, to, granularity });
    body = (
      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>{["সময়", "প্রাপ্তি", "রিফান্ড", "নিট আয়", "খরচ", "কমিশন পরিশোধ", "লাভ/ক্ষতি"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.key} className="border-b border-default-100">
                <td className="px-4 py-2">{granularity === "daily" ? formatDateBn(x.key) : toBnDigits(x.key)}</td>
                <td className="px-4 py-2">{formatBDT(x.received)}</td><td className="px-4 py-2">{formatBDT(x.refunds)}</td>
                <td className="px-4 py-2">{formatBDT(x.income)}</td><td className="px-4 py-2">{formatBDT(x.expense)}</td>
                <td className="px-4 py-2">{formatBDT(x.commissionPaid)}</td>
                <td className={`px-4 py-2 font-medium ${x.profit < 0 ? "text-danger" : ""}`}>{formatBDT(x.profit)}</td>
              </tr>
            ))}
            <tr className="bg-default-50 font-semibold">
              <td className="px-4 py-2">মোট</td><td className="px-4 py-2">{formatBDT(r.totals.received)}</td><td className="px-4 py-2">{formatBDT(r.totals.refunds)}</td>
              <td className="px-4 py-2">{formatBDT(r.totals.income)}</td><td className="px-4 py-2">{formatBDT(r.totals.expense)}</td><td className="px-4 py-2">{formatBDT(r.totals.commissionPaid)}</td>
              <td className={`px-4 py-2 ${r.totals.profit < 0 ? "text-danger" : ""}`}>{formatBDT(r.totals.profit)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  } else if (type === "profit-loss") {
    const pl = await loadProfitLoss(clinicId, { from, to });
    body = (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-medium border border-default-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">আয়</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            <dt>প্রাপ্তি</dt><dd>{formatBDT(pl.income.received)}</dd>
            <dt>রিফান্ড</dt><dd>− {formatBDT(pl.income.refunds)}</dd>
            {Object.entries(pl.income.byMethod).map(([m, v]) => (<><dt key={`${m}k`} className="pl-4 text-default-500">{METHOD_LABELS[m] ?? m}</dt><dd key={`${m}v`} className="text-default-500">{formatBDT(v.net)}</dd></>))}
            <dt className="border-t pt-1 font-semibold">নিট আয়</dt><dd className="border-t pt-1 font-semibold">{formatBDT(pl.income.net)}</dd>
          </dl>
        </div>
        <div className="rounded-medium border border-default-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">ব্যয়</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            {Object.entries(pl.expenses.byCategory).map(([c, v]) => (<><dt key={`${c}k`}>{c}</dt><dd key={`${c}v`}>{formatBDT(v)}</dd></>))}
            <dt className="border-t pt-1">মোট খরচ</dt><dd className="border-t pt-1">{formatBDT(pl.expenses.total)}</dd>
            <dt>কমিশন পরিশোধ</dt><dd>{formatBDT(pl.commissionPaid)}</dd>
          </dl>
        </div>
        <div className={`rounded-medium border p-4 text-lg font-semibold md:col-span-2 ${pl.profit < 0 ? "border-danger-300 bg-danger-50 text-danger-800" : "border-success-300 bg-success-50 text-success-800"}`}>
          {pl.profit < 0 ? "ক্ষতি" : "লাভ"}: {formatBDT(pl.profit)}
        </div>
      </div>
    );
  } else if (type === "due-list") {
    const d = await loadDueList(clinicId);
    body = d.rows.length === 0 ? (
      <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো বকেয়া নেই।</p>
    ) : (
      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>{["ইনভয়েস", "তারিখ", "রোগী", "ফোন", "মোট", "পরিশোধিত", "বকেয়া", "দিন"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {d.rows.map((x) => (
              <tr key={x.id} className="border-b border-default-100">
                <td className="px-4 py-2 font-mono text-xs">{x.invoiceNo}</td><td className="px-4 py-2">{formatDateBn(x.date)}</td>
                <td className="px-4 py-2">{x.patientName}</td><td className="px-4 py-2">{x.patientPhone}</td>
                <td className="px-4 py-2">{formatBDT(x.total)}</td><td className="px-4 py-2">{formatBDT(x.paid)}</td>
                <td className="px-4 py-2 font-medium text-danger">{formatBDT(x.due)}</td><td className="px-4 py-2">{toBnDigits(x.ageDays)}</td>
              </tr>
            ))}
            <tr className="bg-default-50 font-semibold"><td className="px-4 py-2" colSpan={6}>মোট বকেয়া ({toBnDigits(d.count)}টি)</td><td className="px-4 py-2 text-danger">{formatBDT(d.totalDue)}</td><td /></tr>
          </tbody>
        </table>
      </div>
    );
  } else {
    const p = await loadReferrerPayables(clinicId);
    body = p.rows.length === 0 ? (
      <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো রেফারারের প্রাপ্য বাকি নেই।</p>
    ) : (
      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>{["রেফারার", "বকেয়া কমিশন", "কর্তন/ফেরতযোগ্য", "নেট প্রাপ্য", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {p.rows.map((x) => (
              <tr key={x.referrerId} className="border-b border-default-100">
                <td className="px-4 py-2">{x.name}</td><td className="px-4 py-2">{formatBDT(x.dueCommission)} ({toBnDigits(x.dueCount)}টি)</td>
                <td className="px-4 py-2">{x.recoveries ? `− ${formatBDT(x.recoveries)}` : "-"}</td><td className="px-4 py-2 font-medium">{formatBDT(x.netPayable)}</td>
                <td className="px-4 py-2 text-right"><Link href={`/dashboard/referral/statement?referrerId=${x.referrerId}`} className="text-primary hover:underline">স্টেটমেন্ট</Link></td>
              </tr>
            ))}
            <tr className="bg-default-50 font-semibold"><td className="px-4 py-2" colSpan={3}>মোট প্রাপ্য</td><td className="px-4 py-2">{formatBDT(p.totalNetPayable)}</td><td /></tr>
          </tbody>
        </table>
      </div>
    );
  }

  const needsRange = type === "income-expense" || type === "profit-loss";
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">রিপোর্ট</h1>
        <a href={csv} className="rounded-medium border border-default-300 px-3 py-2 text-sm hover:border-primary">CSV এক্সপোর্ট</a>
      </div>
      <SubNav current="/dashboard/accounts/reports" />
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="রিপোর্টের ধরন">
        {tabs.map((t) => (
          <Link key={t.id} href={`/dashboard/accounts/reports?type=${t.id}`} className={`rounded-medium px-3 py-1.5 ${type === t.id ? "bg-default-900 text-white" : "border border-default-300 bg-white hover:border-primary"}`}>{t.label}</Link>
        ))}
      </nav>
      {needsRange ? (
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
          <input type="hidden" name="type" value={type} />
          {type === "income-expense" ? (
            <label className="flex flex-col gap-1"><span className="font-medium">ভাগ</span>
              <select name="granularity" defaultValue={granularity} className={input}>{GRANULARITIES.map((g) => <option key={g} value={g}>{GRAN_LABEL[g]}</option>)}</select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1"><span className="font-medium">থেকে</span><input type="date" name="from" defaultValue={from} className={input} /></label>
          <label className="flex flex-col gap-1"><span className="font-medium">পর্যন্ত</span><input type="date" name="to" defaultValue={to} className={input} /></label>
          <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
        </form>
      ) : null}
      {!range.ok ? <p role="alert" className="text-sm text-danger">{range.message}</p> : null}
      {body}
      {needsRange ? <p className="text-xs text-default-500">নগদ-ভিত্তিক: গৃহীত পেমেন্ট − রিফান্ড; খরচ ও কমিশন পেআউট তারিখ অনুযায়ী।</p> : null}
    </div>
  );
}
