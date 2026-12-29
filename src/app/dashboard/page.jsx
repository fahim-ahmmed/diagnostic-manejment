import { redirect } from "next/navigation";
import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Patient from "@/lib/models/Patient.js";
import Invoice from "@/lib/models/Invoice.js";
import Expense from "@/lib/models/Expense.js";
import Payment from "@/lib/models/Payment.js";
import Test from "@/lib/models/Test.js";
import Doctor from "@/lib/models/Doctor.js";
import Bed from "@/lib/models/Bed.js";
import LabOrder from "@/lib/models/LabOrder.js";
import Commission from "@/lib/models/Commission.js";
import AuditLog from "@/lib/models/AuditLog.js";
import ClinicNotice from "@/lib/models/ClinicNotice.js";
import { formatTaka, toBnDigits } from "@/lib/money.js";
import ExecutiveDashboardCharts from "@/components/dashboard/ExecutiveDashboardCharts.jsx";

export const metadata = { title: "ম্যানেজার এক্সিকিউটিভ ড্যাশবোর্ড" };

const BN_MONTHS = ["জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];

function getDhakaTodayStr() {
  const now = new Date();
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return dhaka.toISOString().slice(0, 10);
}

function getLast6MonthKeys() {
  const now = new Date();
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const year = dhaka.getUTCFullYear();
  const month = dhaka.getUTCMonth();
  const out = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const key = `${y}-${String(m + 1).padStart(2, "0")}`;
    out.push({
      key,
      shortLabel: BN_MONTHS[m],
      label: `${BN_MONTHS[m]} ${toBnDigits(y)}`,
      revenue: 0,
      expense: 0,
      invoiceCount: 0,
    });
  }
  return out;
}

const ACTION_LABELS = {
  "invoice.create": "নতুন ইনভয়েস তৈরি করেছেন",
  "invoice.cancel": "ইনভয়েস বাতিল করেছেন",
  "payment.create": "পেমেন্ট গ্রহণ করেছেন",
  "payment.receive": "পেমেন্ট গ্রহণ করেছেন",
  "payment.refund": "রিফান্ড প্রক্রিয়া করেছেন",
  "expense.create": "দৈনিক খরচ যুক্ত করেছেন",
  "lab.approve": "ল্যাব রিপোর্ট অনুমোদন করেছেন",
  "lab.result": "ল্যাব রেজাল্ট এন্ট্রি করেছেন",
  "doctor.create": "নতুন ডাক্তার যুক্ত করেছেন",
  "test.create": "নতুন টেস্ট যুক্ত করেছেন",
  "staff.create": "স্টাফ অ্যাকাউন্ট আপডেট করেছেন",
  "settings.update": "ক্লিনিক সেটিংস আপডেট করেছেন",
  "website.update": "পাবলিক ওয়েবসাইট আপডেট করেছেন",
};

function timeAgoBn(dateVal) {
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(dateVal).getTime()) / 60000));
  if (diffMin < 60) return `${toBnDigits(diffMin)} মি. আগে`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${toBnDigits(hrs)} ঘন্টা আগে`;
  return `${toBnDigits(Math.floor(hrs / 24))} দিন আগে`;
}

export default async function DashboardHome() {
  const { clinicId, clinic, role } = await requireClinicPage();
  if (role === "receptionist" || role === "cashier") redirect("/dashboard/billing/new");
  if (role === "lab_tech") redirect("/dashboard/lab");
  await connectDB();

  const todayStr = getDhakaTodayStr();
  const currentMonthKey = todayStr.slice(0, 7);
  const monthBuckets = getLast6MonthKeys();
  const sixMonthStartStr = `${monthBuckets[0].key}-01`;

  const [
    totalDoctors,
    totalPatients,
    recentInvoices,
    recentExpenses,
    todayPayments,
    dueInvoices,
    availableBeds,
    occupiedBeds,
    totalLabOrders,
    completedLabOrders,
    pendingLabOrders,
    unpaidCommissions,
    recentAudits,
    activeNotices,
  ] = await Promise.all([
    scoped(Doctor, clinicId).countDocuments({ active: { $ne: false } }),
    scoped(Patient, clinicId).countDocuments({}),
    scoped(Invoice, clinicId)
      .find({ status: "active", date: { $gte: sixMonthStartStr } })
      .select("date total paid due referrer items")
      .lean(),
    scoped(Expense, clinicId)
      .find({ date: { $gte: sixMonthStartStr } })
      .select("date amount")
      .lean(),
    scoped(Payment, clinicId)
      .find({ date: todayStr })
      .select("amount method kind")
      .lean()
      .catch(() => []),
    scoped(Invoice, clinicId).find({ status: "active", due: { $gt: 0 } }).select("due").lean(),
    clinic.modules?.inpatient ? scoped(Bed, clinicId).countDocuments({ status: "available" }) : Promise.resolve(0),
    clinic.modules?.inpatient ? scoped(Bed, clinicId).countDocuments({ status: "occupied" }) : Promise.resolve(0),
    clinic.modules?.lab ? scoped(LabOrder, clinicId).countDocuments({}) : Promise.resolve(0),
    clinic.modules?.lab
      ? scoped(LabOrder, clinicId).countDocuments({ status: { $in: ["approved", "delivered"] } })
      : Promise.resolve(0),
    clinic.modules?.lab
      ? scoped(LabOrder, clinicId).countDocuments({ status: { $in: ["ordered", "sample_collected", "processing", "result_entered"] } })
      : Promise.resolve(0),
    scoped(Commission, clinicId)
      .find({ status: { $ne: "paid" } })
      .select("amount")
      .lean()
      .catch(() => []),
    scoped(AuditLog, clinicId).find({}).sort({ createdAt: -1 }).limit(5).lean(),
    ClinicNotice.find({
      active: true,
      $or: [{ targetType: "all" }, { targetType: "clinic", clinicId }],
    })
      .sort({ createdAt: -1 })
      .limit(2)
      .lean(),
  ]);

  const bucketMap = new Map(monthBuckets.map((b) => [b.key, b]));
  let todaySales = 0;
  let monthRevenue = 0;
  let monthCollected = 0;
  let monthExpense = 0;
  let monthTestsDone = 0;

  const refMap = new Map();

  for (const inv of recentInvoices) {
    const t = Number(inv.total) || 0;
    const p = Number(inv.paid) || 0;
    const mKey = String(inv.date || "").slice(0, 7);
    const b = bucketMap.get(mKey);
    if (b) {
      b.revenue += t;
      b.invoiceCount += 1;
    }
    if (inv.date === todayStr) {
      todaySales += t;
    }
    if (mKey === currentMonthKey) {
      monthRevenue += t;
      monthCollected += p;
      const testItems = Array.isArray(inv.items) ? inv.items.filter((it) => it.type === "test" || it.type === "package").length : 0;
      monthTestsDone += testItems || 1;

      if (inv.referrer?.name) {
        const rName = inv.referrer.name;
        const cur = refMap.get(rName) || { name: rName, dept: inv.referrer.type || "রেফারেল", count: 0, revenue: 0 };
        cur.count += 1;
        cur.revenue += t;
        refMap.set(rName, cur);
      }
    }
  }

  for (const exp of recentExpenses) {
    const amt = Number(exp.amount) || 0;
    const mKey = String(exp.date || "").slice(0, 7);
    const b = bucketMap.get(mKey);
    if (b) b.expense += amt;
    if (mKey === currentMonthKey) monthExpense += amt;
  }

  let todayCash = 0;
  let todayDigital = 0;
  for (const pay of todayPayments) {
    const amt = (pay.kind === "refund" ? -1 : 1) * (Number(pay.amount) || 0);
    if (pay.method === "cash") todayCash += amt;
    else todayDigital += amt;
  }

  const totalDue = dueInvoices.reduce((s, i) => s + (Number(i.due) || 0), 0);
  const monthNetProfit = monthCollected - monthExpense;
  const commissionDueTotal = unpaidCommissions.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const labEfficiency = totalLabOrders > 0 ? Math.round((completedLabOrders / totalLabOrders) * 100) : 100;
  const totalBeds = availableBeds + occupiedBeds;
  const bedOccupancy = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  const topReferrers = Array.from(refMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-5">
      {/* মাদার অ্যাকাউন্টের জরুরি নোটিশ */}
      {activeNotices.length > 0 ? (
        <div className="flex flex-col gap-2">
          {activeNotices.map((n) => (
            <div
              key={String(n._id)}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                n.severity === "urgent"
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : n.severity === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-sky-200 bg-sky-50 text-sky-900"
              }`}
            >
              <div>
                <b className="font-bold">📢 {n.title}:</b> {n.message}
              </div>
              <Link href="/dashboard/subscription" className="font-bold underline">
                বিস্তারিত →
              </Link>
            </div>
          ))}
        </div>
      ) : null}

      {/* ক্লিন এক্সিকিউটিভ পেজ হেডার (ইমেজ ১-এর মতো) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            ম্যানেজার এক্সিকিউটিভ ড্যাশবোর্ড
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {clinic.name} — ক্লিনিক অপারেশন, আয় এবং ক্লিনিক্যাল মেট্রিক্স সারসংক্ষেপ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs">
            আজ: {toBnDigits(todayStr)}
          </span>
          <Link
            href="/dashboard/accounts"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            ⬇ হিসাব রিপোর্ট
          </Link>
          <Link
            href="/dashboard/tests"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-800"
          >
            + নতুন টেস্ট / প্যাকেজ
          </Link>
        </div>
      </div>

      {/* সারি ১: ৪টি ক্লিন হোয়াইট KPI কার্ড (ইমেজ ১-এর মতো) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">আজকের আয়</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-sm text-teal-700">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tracking-tight text-slate-900">
            {formatTaka(todaySales)}
          </p>
          <span className="mt-2 inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            ↑ এই মাসে {formatTaka(monthRevenue)}
          </span>
          <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            নগদ: {formatTaka(todayCash)} · MFS/কার্ড: {formatTaka(todayDigital)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">নিট লাভ (এই মাস)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-sm text-emerald-700">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tracking-tight text-slate-900">
            {formatTaka(monthNetProfit)}
          </p>
          <span className="mt-2 inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            ✓ লাইভ লাভ-ক্ষতি
          </span>
          <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            জমা {formatTaka(monthCollected)} − খরচ {formatTaka(monthExpense)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">মোট টেস্ট সম্পন্ন</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-50 text-sm text-cyan-700">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/></svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tracking-tight text-slate-900">
            {toBnDigits(monthTestsDone)}
          </p>
          <span className="mt-2 inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            ↑ মোট রোগী {toBnDigits(totalPatients)} জন
          </span>
          <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            অনুমোদিত ল্যাব: {toBnDigits(completedLabOrders)} · ডাক্তার: {toBnDigits(totalDoctors)} জন
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">মোট বকেয়া (Due)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-sm text-amber-700">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/></svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tracking-tight text-slate-900">
            {formatTaka(totalDue)}
          </p>
          <span className="mt-2 inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            ⏳ আদায়যোগ্য বকেয়া
          </span>
          <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            {toBnDigits(dueInvoices.length)}টি বকেয়া ইনভয়েস বাকি আছে
          </p>
        </div>
      </div>

      {/* সারি ২: স্মুথ ডুয়াল-লাইন চার্ট (বামে ৮ কল) + ক্লিনিক ক্যাপাসিটি ও ল্যাব স্ট্যাটাস (ডানে ৪ কল) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ExecutiveDashboardCharts monthlySeries={monthBuckets} />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-4">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900">ক্লিনিক ক্যাপাসিটি ও ল্যাব স্ট্যাটাস</h2>

            <div className="mt-5 flex flex-col gap-4">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>ল্যাব রিপোর্ট সম্পন্ন হার</span>
                  <span className="font-mono font-extrabold text-slate-900">{toBnDigits(labEfficiency)}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${labEfficiency}%` }}
                    className="h-full rounded-full bg-teal-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>কেবিন ও রুম অকুপেন্সি</span>
                  <span className="font-mono font-extrabold text-slate-900">{toBnDigits(bedOccupancy)}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${bedOccupancy}%` }}
                    className="h-full rounded-full bg-teal-600 transition-all"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Link
              href="/dashboard/referral"
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-teal-400"
            >
              <p className="text-[11px] font-semibold text-slate-500">ডাক্তার কমিশন বকেয়া</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-slate-900">
                {formatTaka(commissionDueTotal)}
              </p>
            </Link>
            <Link
              href="/dashboard/lab"
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-teal-400"
            >
              <p className="text-[11px] font-semibold text-slate-500">পেন্ডিং টেস্ট রিপোর্ট</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-slate-900">
                {toBnDigits(pendingLabOrders)}
              </p>
            </Link>
          </div>
        </div>
      </div>

      {/* সারি ৩: টপ রেফারেল ডাক্তার টেবিল (বামে ৮ কল) + সাম্প্রতিক স্টাফ অডিট অ্যাক্টিভিটি (ডানে ৪ কল) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">টপ রেফারেল ডাক্তার (এই মাস)</h2>
            <Link href="/dashboard/referral" className="text-xs font-bold text-teal-700 hover:underline">
              কমিশন রিপোর্ট →
            </Link>
          </div>

          {topReferrers.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
              এই মাসে এখনো কোনো রেফারেল ডাক্তারের বিল এন্ট্রি হয়নি।
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="pb-2.5 font-bold">ডাক্তারের নাম</th>
                    <th className="pb-2.5 font-bold">ধরন</th>
                    <th className="pb-2.5 font-bold">রেফারেল</th>
                    <th className="pb-2.5 font-bold">মোট বিল</th>
                    <th className="pb-2.5 text-right font-bold">স্ট্যাটাস</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topReferrers.map((r) => (
                    <tr key={r.name} className="hover:bg-slate-50/70">
                      <td className="py-3 font-bold text-slate-900">{r.name}</td>
                      <td className="py-3 text-slate-500">{r.dept}</td>
                      <td className="py-3 font-semibold text-slate-700">{toBnDigits(r.count)} জন রোগী</td>
                      <td className="py-3 font-mono font-bold text-slate-900">{formatTaka(r.revenue)}</td>
                      <td className="py-3 text-right">
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          সক্রিয়
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">সাম্প্রতিক স্টাফ ও অডিট অ্যাক্টিভিটি</h2>
            <Link href="/dashboard/audit" className="text-xs font-bold text-teal-700 hover:underline">
              সব দেখুন
            </Link>
          </div>

          {recentAudits.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
              সাম্প্রতিক কোনো স্টাফ অ্যাক্টিভিটি নেই।
            </p>
          ) : (
            <div className="mt-4 flex flex-col gap-3.5">
              {recentAudits.map((a) => {
                const init = (a.userName || "S").trim().charAt(0).toUpperCase();
                return (
                  <div key={String(a._id)} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-extrabold text-slate-700">
                      {init}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-snug text-slate-800">
                        <b className="font-bold text-slate-900">{a.userName || "স্টাফ"}</b>{" "}
                        {ACTION_LABELS[a.action] || a.action}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{timeAgoBn(a.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
