import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { todayDhaka } from "@/lib/opd/dates.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/billing/constants.js";
import { checkReportRange } from "@/lib/billing/reports.js";
import { dailyCollectionReport, doctorDiscountReport } from "@/lib/billing/report-service.js";

export const metadata = { title: "বিলিং রিপোর্ট" };

const input = "rounded-medium border border-default-200 px-3 py-2 outline-none focus:border-primary";
const th = "px-4 py-3 font-medium";

export default async function BillingReportsPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "billing.view" });
  const sp = (await searchParams) || {};
  const today = todayDhaka();
  const from = sp.from || today;
  const to = sp.to || today;
  const range = checkReportRange(from, to);

  let discount = null;
  let daily = null;
  if (range.ok) {
    await connectDB();
    [discount, daily] = await Promise.all([doctorDiscountReport(clinicId, from, to), dailyCollectionReport(clinicId, from, to)]);
  }
  const qs = `from=${from}&to=${to}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">বিলিং রিপোর্ট</h1>
        <Link href="/dashboard/billing" className="text-sm text-primary hover:underline">বিলের তালিকা</Link>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">থেকে</span><input type="date" name="from" defaultValue={from} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-medium">পর্যন্ত</span><input type="date" name="to" defaultValue={to} className={input} /></label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
      </form>
      {!range.ok ? <p role="alert" className="text-sm text-danger">{range.message}</p> : null}

      {discount ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">ডাক্তার অনুযায়ী ডিসকাউন্ট</h2>
            <a href={`/api/v1/invoices/reports/doctor-discount?${qs}&format=csv`} className="rounded-medium border border-default-300 px-3 py-1.5 text-sm hover:border-primary">CSV এক্সপোর্ট</a>
          </div>
          <p className="text-xs text-default-500">বাতিল ইনভয়েস বাদ। গড় % = ওই ডাক্তারের ডিসকাউন্ট দেওয়া ইনভয়েসগুলোর ডিসকাউন্ট %-এর সাধারণ গড়।</p>
          {discount.rows.length === 0 ? (
            <p className="rounded-medium border border-dashed border-default-300 bg-white p-6 text-center text-default-500">এই সময়ে কোনো ডিসকাউন্ট নেই।</p>
          ) : (
            <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-default-200 bg-default-50 text-default-600">
                  <tr><th className={th}>ডাক্তার</th><th className={`${th} text-right`}>ইনভয়েস</th><th className={`${th} text-right`}>মোট ডিসকাউন্ট</th><th className={`${th} text-right`}>গড় %</th></tr>
                </thead>
                <tbody>
                  {discount.rows.map((r) => (
                    <tr key={r.doctorId || "none"} className="border-b border-default-100">
                      <td className="px-4 py-3">{r.doctorName}</td>
                      <td className="px-4 py-3 text-right">{toBnDigits(r.invoices)}</td>
                      <td className="px-4 py-3 text-right">{formatBDT(r.totalDiscount)}</td>
                      <td className="px-4 py-3 text-right">{toBnDigits(r.avgPercent)}%</td>
                    </tr>
                  ))}
                  <tr className="bg-default-50 font-medium">
                    <td className="px-4 py-3">মোট</td>
                    <td className="px-4 py-3 text-right">{toBnDigits(discount.totals.invoices)}</td>
                    <td className="px-4 py-3 text-right">{formatBDT(discount.totals.totalDiscount)}</td>
                    <td className="px-4 py-3" />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {daily ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">দৈনিক কালেকশন (মাধ্যম অনুযায়ী)</h2>
            <a href={`/api/v1/invoices/reports/daily-collection?${qs}&format=csv`} className="rounded-medium border border-default-300 px-3 py-1.5 text-sm hover:border-primary">CSV এক্সপোর্ট</a>
          </div>
          <p className="text-xs text-default-500">প্রতিটা ঘর নিট (জমা − রিফান্ড)। রিফান্ড যে মাধ্যমে ফেরত দেওয়া হয়েছে সেই মাধ্যম থেকে কাটা হয়।</p>
          {daily.days.length === 0 ? (
            <p className="rounded-medium border border-dashed border-default-300 bg-white p-6 text-center text-default-500">এই সময়ে কোনো লেনদেন নেই।</p>
          ) : (
            <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-default-200 bg-default-50 text-default-600">
                  <tr>
                    <th className={th}>তারিখ</th>
                    {PAYMENT_METHODS.map((m) => <th key={m} className={`${th} text-right`}>{PAYMENT_METHOD_LABELS[m]}</th>)}
                    <th className={`${th} text-right`}>নিট মোট</th>
                  </tr>
                </thead>
                <tbody>
                  {daily.days.map((d) => (
                    <tr key={d.date} className="border-b border-default-100">
                      <td className="px-4 py-3">{formatDateBn(d.date)}</td>
                      {PAYMENT_METHODS.map((m) => <td key={m} className="px-4 py-3 text-right">{formatBDT(d.byMethod[m].net)}</td>)}
                      <td className="px-4 py-3 text-right font-medium">{formatBDT(d.net)}</td>
                    </tr>
                  ))}
                  <tr className="bg-default-50 font-medium">
                    <td className="px-4 py-3">মোট</td>
                    {PAYMENT_METHODS.map((m) => <td key={m} className="px-4 py-3 text-right">{formatBDT(daily.totals.byMethod[m].net)}</td>)}
                    <td className="px-4 py-3 text-right">{formatBDT(daily.totals.net)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
