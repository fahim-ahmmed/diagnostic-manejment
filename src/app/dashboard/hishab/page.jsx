import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Invoice from "@/lib/models/Invoice.js";
import Expense from "@/lib/models/Expense.js";
import { todayDhaka } from "@/lib/opd/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";

export const metadata = { title: "হিসাব ও আয়-ব্যয়" };

function shiftDate(ymd, days) {
  const d = new Date(`${ymd}T00:00:00+06:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(d);
}

function monthStart(ymd) {
  return `${ymd.slice(0, 7)}-01`;
}

export default async function HishabPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "settings.manage" });
  const sp = await searchParams;
  const today = todayDhaka();
  const range = sp?.range || "today";

  let from = sp?.from || today;
  let to = sp?.to || today;
  if (!sp?.from && !sp?.to) {
    if (range === "yesterday") {
      from = shiftDate(today, -1);
      to = from;
    } else if (range === "7d") {
      from = shiftDate(today, -6);
      to = today;
    } else if (range === "month") {
      from = monthStart(today);
      to = today;
    } else {
      from = today;
      to = today;
    }
  }

  const startDt = new Date(`${from}T00:00:00+06:00`);
  const endDt = new Date(`${to}T23:59:59.999+06:00`);

  await connectDB();
  const [invoices, expenses] = await Promise.all([
    scoped(Invoice, clinicId)
      .find({ createdAt: { $gte: startDt, $lte: endDt }, status: { $ne: "cancelled" } })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    scoped(Expense, clinicId)
      .find({ date: { $gte: from, $lte: to } })
      .lean()
      .catch(() => []),
  ]);

  const totalBilled = invoices.reduce((s, x) => s + (x.netTotal || 0), 0);
  const totalPaid = invoices.reduce((s, x) => s + (x.paidTotal || 0), 0);
  const totalDue = Math.max(0, totalBilled - totalPaid);
  const totalExpense = expenses.reduce((s, x) => s + (x.amount || 0), 0);
  const netCash = totalPaid - totalExpense;

  const PRESETS = [
    { key: "today", label: "আজকের হিসাব" },
    { key: "yesterday", label: "গতকাল" },
    { key: "7d", label: "গত ৭ দিন" },
    { key: "month", label: "এই মাস" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">হিসাব ও আয়-ব্যয়</h1>
          <p className="mt-1 text-sm text-slate-500">
            যেকোনো তারিখ ফিল্টার করে মোট বিল, আদায় (Paid), বাকি (Due) ও নিট আয় দেখুন।
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Link
              key={p.key}
              href={`/dashboard/hishab?range=${p.key}`}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                !sp?.from && range === p.key
                  ? "bg-teal-700 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      {/* কাস্টম তারিখ ফিল্টার */}
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>শুরুর তারিখ</span>
          <input
            type="date"
            name="from"
            defaultValue={from}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>শেষ তারিখ</span>
          <input
            type="date"
            name="to"
            defaultValue={to}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
          />
        </label>
        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-700"
        >
          হিসাব দেখুন
        </button>
      </form>

      {/* ৪টি মূল হিসাব কার্ড */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-teal-600 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">মোট আদায় (Paid)</div>
          <div className="mt-2 text-2xl font-extrabold text-teal-700">{formatBDT(totalPaid)}</div>
          <div className="mt-1 text-xs text-slate-500">মোট বিল: {toBnDigits(invoices.length)}টি</div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-indigo-600 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">মোট বিল অ্যামাউন্ট</div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{formatBDT(totalBilled)}</div>
          <div className="mt-1 text-xs text-slate-500">ডিসকাউন্ট বাদে নিট বিল</div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">মোট বাকি (Due)</div>
          <div className="mt-2 text-2xl font-extrabold text-amber-700">{formatBDT(totalDue)}</div>
          <div className="mt-1 text-xs text-slate-500">রোগীদের কাছে পাওনা</div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-emerald-600 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">নিট ক্যাশ ব্যালেন্স</div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700">{formatBDT(netCash)}</div>
          <div className="mt-1 text-xs text-slate-500">মোট খরচ: {formatBDT(totalExpense)}</div>
        </div>
      </div>

      {/* বিলের তালিকা (শুধু দেখার জন্য) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-800">
            বিলের বিস্তারিত তালিকা ({from === to ? from : `${from} থেকে ${to}`})
          </h2>
        </div>
        {invoices.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            এই তারিখে কোনো বিল পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-white text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">বিল নম্বর</th>
                  <th className="px-4 py-3 font-semibold">রোগীর নাম</th>
                  <th className="px-4 py-3 font-semibold">মোট বিল</th>
                  <th className="px-4 py-3 font-semibold">আদায়</th>
                  <th className="px-4 py-3 font-semibold">বাকি</th>
                  <th className="px-4 py-3 font-semibold">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const due = Math.max(0, (inv.netTotal || 0) - (inv.paidTotal || 0));
                  return (
                    <tr key={String(inv._id)} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {inv.invoiceNo || "-"}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {inv.patientSnapshot?.name || "রোগী"}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{formatBDT(inv.netTotal || 0)}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">{formatBDT(inv.paidTotal || 0)}</td>
                      <td className="px-4 py-3 font-semibold text-amber-700">{formatBDT(due)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            due === 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {due === 0 ? "পেইড (PAID)" : "বাকি (DUE)"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
