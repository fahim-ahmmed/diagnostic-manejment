import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Invoice from "@/lib/models/Invoice.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import { todayDhaka } from "@/lib/opd/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";

export const metadata = { title: "মোট বিল ও টেস্ট লিস্ট" };

function countTestsInInvoice(inv) {
  let n = 0;
  for (const item of inv.items || []) {
    if (item.type === "test") n += Number(item.qty) || 1;
    else if (item.type === "package") n += Math.max(1, (item.tests || []).length) * (Number(item.qty) || 1);
  }
  return n;
}

export default async function BillingListPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "billing.view" });
  const sp = await searchParams;
  await connectDB();

  const today = todayDhaka();
  const range = sp?.range || "today"; // today | 7d | all
  const payFilter = sp?.pay || "all"; // all | paid | due
  const q = (sp?.q || "").trim();

  const filter = { status: "active" };
  if (range === "today") {
    filter.date = today;
  } else if (range === "7d") {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    filter.date = { $gte: d.toISOString().slice(0, 10) };
  }

  if (payFilter === "due") filter.due = { $gt: 0 };
  else if (payFilter === "paid") filter.due = { $lte: 0 };

  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { invoiceNo: re },
      { "patient.name": re },
      { "patient.phone": re },
      { "items.name": re },
    ];
  }

  const invoices = await scoped(Invoice, clinicId)
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(120)
    .lean();

  let totalTests = 0;
  let totalBill = 0;
  let totalPaid = 0;
  let totalDue = 0;

  for (const inv of invoices) {
    totalTests += countTestsInInvoice(inv);
    totalBill += Number(inv.total) || 0;
    totalPaid += Number(inv.paid) || 0;
    totalDue += Number(inv.due) || 0;
  }

  const mkLink = (next) => {
    const p = new URLSearchParams();
    const r = next.range ?? range;
    const pf = next.pay ?? payFilter;
    const sq = next.q !== undefined ? next.q : q;
    if (r) p.set("range", r);
    if (pf && pf !== "all") p.set("pay", pf);
    if (sq) p.set("q", sq);
    return `/dashboard/billing?${p.toString()}`;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* হেডার */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">📋 মোট বিল ও টেস্ট তালিকা</h1>
          <p className="text-xs text-slate-500">
            মোট কতগুলো টেস্ট ও বিল হয়েছে তার সম্পূর্ণ হিসাব এবং পেমেন্ট স্ট্যাটাস।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/billing/new"
            className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-800"
          >
            ⚡ নতুন বিল (POS)
          </Link>
          <Link
            href="/dashboard/billing/due"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            💳 ডিউ কালেকশন
          </Link>
        </div>
      </div>

      {/* ৪টি প্রফেশনাল KPI কার্ড */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500">মোট টেস্ট সংখ্যা</p>
          <p className="mt-1.5 text-2xl font-extrabold text-blue-700">{toBnDigits(totalTests)}টি</p>
          <p className="mt-1 text-[11px] text-slate-500">মোট {toBnDigits(invoices.length)}টি ইনভয়েসে</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500">মোট বিল</p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900">{formatBDT(totalBill)}</p>
          <p className="mt-1 text-[11px] text-slate-500">{range === "today" ? "আজকের মোট বিক্রয়" : range === "7d" ? "গত ৭ দিনের বিক্রয়" : "সর্বমোট বিক্রয়"}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500">মোট নগদ / জমা</p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-700">{formatBDT(totalPaid)}</p>
          <p className="mt-1 text-[11px] text-emerald-700/80">আদায় হয়েছে</p>
        </div>
        <Link
          href="/dashboard/billing/due"
          className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm transition hover:border-rose-300 hover:bg-rose-50"
        >
          <p className="text-xs font-bold text-rose-700">মোট বাকি (ডিউ)</p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-rose-700">{formatBDT(totalDue)}</p>
          <p className="mt-1 text-[11px] font-semibold text-rose-600">ডিউ কালেকশনে যান →</p>
        </Link>
      </div>

      {/* ফিল্টার ও সার্চ বার */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "today", label: "আজ" },
            { id: "7d", label: "গত ৭ দিন" },
            { id: "all", label: "সব তারিখ" },
          ].map((r) => (
            <Link
              key={r.id}
              href={mkLink({ range: r.id })}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                range === r.id ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {r.label}
            </Link>
          ))}
          <span className="mx-1 h-4 w-px bg-slate-200" />
          {[
            { id: "all", label: "সব বিল" },
            { id: "paid", label: "পেইড" },
            { id: "due", label: "বাকি আছে" },
          ].map((pf) => (
            <Link
              key={pf.id}
              href={mkLink({ pay: pf.id })}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                payFilter === pf.id ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {pf.label}
            </Link>
          ))}
        </div>

        <form method="get" className="flex items-center gap-2">
          <input type="hidden" name="range" value={range} />
          <input type="hidden" name="pay" value={payFilter} />
          <input
            name="q"
            defaultValue={q}
            placeholder="ইনভয়েস নং, রোগী বা টেস্ট খুঁজুন..."
            className="w-60 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            খুঁজুন
          </button>
        </form>
      </div>

      {/* বিল ও টেস্ট টেবিল */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
            <tr>
              <th className="px-4 py-3">ইনভয়েস ও তারিখ</th>
              <th className="px-4 py-3">রোগীর তথ্য</th>
              <th className="px-4 py-3">টেস্টসমূহ</th>
              <th className="px-4 py-3 text-right">মোট / জমা</th>
              <th className="px-4 py-3 text-right">বাকি</th>
              <th className="px-4 py-3 text-right">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                  এই ফিল্টারে কোনো বিল বা টেস্ট পাওয়া যায়নি।
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const tCount = countTestsInInvoice(inv);
                const due = Number(inv.due) || 0;
                return (
                  <tr key={String(inv._id)} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link
                        href={`/dashboard/billing/${inv._id}`}
                        className="font-mono text-xs font-extrabold text-blue-700 hover:underline"
                      >
                        {inv.invoiceNo}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">{inv.date}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{inv.patient?.name || "—"}</p>
                      <p className="font-mono text-[11px] text-slate-500">{inv.patient?.phone || "মোবাইল নেই"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-extrabold text-blue-800 border border-blue-200">
                          {toBnDigits(tCount)}টি টেস্ট
                        </span>
                        {(inv.items || []).slice(0, 3).map((it, idx) => (
                          <span
                            key={idx}
                            className="max-w-[140px] truncate rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {it.name}
                          </span>
                        ))}
                        {(inv.items || []).length > 3 ? (
                          <span className="text-[11px] font-bold text-slate-500">
                            +{toBnDigits((inv.items || []).length - 3)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      <p className="font-extrabold text-slate-900">{formatBDT(inv.total)}</p>
                      <p className="text-[11px] font-semibold text-emerald-700">জমা: {formatBDT(inv.paid)}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {due > 0 ? (
                        <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 font-mono text-xs font-extrabold text-rose-700">
                          {formatBDT(due)}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          ✓ পেইড
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/dashboard/billing/${inv._id}/print`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          🖨️ রিসিট
                        </Link>
                        {due > 0 ? (
                          <Link
                            href={`/dashboard/billing/due?q=${encodeURIComponent(inv.invoiceNo)}`}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            💳 ডিউ নিন
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
