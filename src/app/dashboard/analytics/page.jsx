import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { resolveRange, sumField } from "@/lib/analytics/bucket.js";
import { METHOD_LABELS, REPORTS, REPORT_KEYS } from "@/lib/analytics/reports.js";
import { getRangeReport, getTodaySummary } from "@/lib/analytics/service.js";
import { BarSeries, HBars, StackedBars } from "@/components/analytics/Charts.jsx";

export const metadata = { title: "অ্যানালিটিক্স" };

const card = "rounded-medium border border-default-200 bg-white p-5";

export default async function AnalyticsPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "analytics.view" });
  const sp = await searchParams;
  const range = resolveRange(sp?.from || "", sp?.to || "");
  const field = "rounded-medium border border-default-200 bg-white px-3 py-2";

  await connectDB();
  const today = await getTodaySummary(clinicId);
  const report = range.ok ? await getRangeReport(clinicId, range.from, range.to) : null;
  const exportHref = (key) => `/api/v1/analytics/export?report=${key}&from=${range.from ?? ""}&to=${range.to ?? ""}`;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">অ্যানালিটিক্স</h1>

      <section className="grid gap-4 sm:grid-cols-4">
        <div className={card}>
          <p className="text-xs text-default-500">আজ ({formatDateBn(today.date)}) রোগী</p>
          <p className="text-2xl font-semibold">{toBnDigits(today.patients)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-default-500">আজকের কালেকশন (নিট)</p>
          <p className="text-2xl font-semibold">{formatBDT(today.collection)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-default-500">আজকের ইনভয়েসে বাকি</p>
          <p className="text-2xl font-semibold">{formatBDT(today.dueToday)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-default-500">মোট বকেয়া ({toBnDigits(today.dueInvoices)}টি ইনভয়েস)</p>
          <p className="text-2xl font-semibold">{formatBDT(today.dueTotal)}</p>
        </div>
      </section>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">থেকে</span>
          <input type="date" name="from" defaultValue={range.from || sp?.from || ""} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">পর্যন্ত</span>
          <input type="date" name="to" defaultValue={range.to || sp?.to || ""} className={field} />
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
        <Link href="/dashboard/analytics" className="px-2 py-2 text-default-600 hover:text-primary">শেষ ৩০ দিন</Link>
      </form>

      {!range.ok ? (
        <p role="alert" className="rounded-medium border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">{range.message}</p>
      ) : (
        <>
          <p className="text-sm text-default-500">
            {formatDateBn(range.from)} থেকে {formatDateBn(range.to)} ({toBnDigits(range.days)} দিন) · সব তারিখ ঢাকার সময়ে
          </p>

          <section className={card}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">দৈনিক আয় · মোট {formatBDT(report.totalIncome)}</h2>
              <a href={exportHref("daily")} className="text-sm text-primary hover:underline">CSV</a>
            </div>
            <BarSeries label="দৈনিক আয়" money data={report.dailyIncome.map((d) => ({ date: d.date, value: d.income }))} />
            <p className="mt-2 text-xs text-default-500">পেমেন্ট ও রিফান্ড মিলিয়ে নিট আয়, পেমেন্টের তারিখ অনুযায়ী।</p>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className={card}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold">পেমেন্ট মাধ্যম</h2>
                <a href={exportHref("methods")} className="text-sm text-primary hover:underline">CSV</a>
              </div>
              <HBars
                empty="এই সময়ে কোনো পেমেন্ট নেই"
                rows={report.methods.map((m) => ({ name: METHOD_LABELS[m.method] || m.method, value: m.total, text: `${formatBDT(m.total)} · ${toBnDigits(m.count)}টি` }))}
              />
            </section>

            <section className={card}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold">সর্বাধিক টেস্ট (শীর্ষ ১০)</h2>
                <a href={exportHref("tests")} className="text-sm text-primary hover:underline">CSV</a>
              </div>
              <HBars
                empty="এই সময়ে কোনো টেস্ট বিক্রি নেই"
                rows={report.topTests.map((t) => ({ name: `${t.name} (${t.code})`, value: t.count, text: `${toBnDigits(t.count)}টি` }))}
              />
            </section>
          </div>

          <section className={card}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">ডাক্তার অনুযায়ী</h2>
              <a href={exportHref("doctors")} className="text-sm text-primary hover:underline">CSV</a>
            </div>
            {report.doctors.length === 0 ? (
              <p className="text-sm text-default-500">এই সময়ে কোনো সিরিয়াল নেই</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-default-200 text-default-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">ডাক্তার</th>
                      <th className="px-3 py-2 font-medium">রোগী</th>
                      <th className="px-3 py-2 font-medium">সিরিয়াল</th>
                      <th className="px-3 py-2 font-medium">ভিজিট ফি</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.doctors.map((d) => (
                      <tr key={d.doctorId} className="border-b border-default-100 last:border-0">
                        <td className="px-3 py-2">{d.name}</td>
                        <td className="px-3 py-2">{toBnDigits(d.patients)}</td>
                        <td className="px-3 py-2">{toBnDigits(d.appointments)}</td>
                        <td className="px-3 py-2">{formatBDT(d.income)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-2 text-xs text-default-500">বাতিল সিরিয়াল বাদ। ভিজিট ফি ধরা হয় শুধু “উপস্থিত” ও “দেখা হয়েছে” সিরিয়ালের।</p>
          </section>

          <section className={card}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                নতুন বনাম পুরনো রোগী · নতুন {toBnDigits(sumField(report.newVsReturning, "new"))}, পুরনো {toBnDigits(sumField(report.newVsReturning, "returning"))}
              </h2>
              <a href={exportHref("newreturning")} className="text-sm text-primary hover:underline">CSV</a>
            </div>
            <StackedBars label="নতুন বনাম পুরনো রোগী" data={report.newVsReturning} aKey="new" bKey="returning" aLabel="নতুন" bLabel="পুরনো" />
            <p className="mt-2 text-xs text-default-500">সিরিয়াল নেওয়া রোগীদের মধ্যে: যেদিন নিবন্ধন হয়েছে সেদিনের ভিজিট “নতুন”, পরের ভিজিট “পুরনো”।</p>
          </section>

          <p className="text-xs text-default-400">
            রিপোর্ট: {REPORT_KEYS.map((k) => REPORTS[k].label).join(" · ")} (প্রতিটা সেকশনের CSV লিংক থেকে নামান)
          </p>
        </>
      )}
    </div>
  );
}
