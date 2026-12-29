import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { getCommissionSettings } from "@/lib/referral/service.js";
import { loadDoctorDiscounts } from "@/lib/accounts/service.js";
import { isValidDateString, monthRange, todayDhaka } from "@/lib/accounts/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import SubNav from "@/components/referral/SubNav.jsx";

export const metadata = { title: "ডাক্তার-ভিত্তিক ডিসকাউন্ট" };
const input = "rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary";
const BORNE = { clinic: "ক্লিনিক বহন করে", doctor: "ডাক্তার পুরোটা বহন করে", shared: "ভাগাভাগি" };

export default async function DoctorDiscountsPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "referral.view" });
  const sp = await searchParams;
  const def = monthRange(todayDhaka().slice(0, 7));
  let from = isValidDateString(sp?.from) ? sp.from : def.from;
  let to = isValidDateString(sp?.to) ? sp.to : def.to;
  if (from > to) [from, to] = [to, from];

  const [g, settings] = await Promise.all([loadDoctorDiscounts(clinicId, { from, to }), getCommissionSettings(clinicId)]);
  const qs = new URLSearchParams({ from, to, format: "csv" });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ডাক্তার-ভিত্তিক ডিসকাউন্ট</h1>
        <a href={`/api/v1/reports/doctor-discounts?${qs}`} className="rounded-medium border border-default-300 px-3 py-2 text-sm hover:border-primary">CSV এক্সপোর্ট</a>
      </div>
      <SubNav current="/dashboard/referral/doctor-discounts" />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">থেকে</span><input type="date" name="from" defaultValue={from} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-medium">পর্যন্ত</span><input type="date" name="to" defaultValue={to} className={input} /></label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
      </form>

      <div role={g.reconciled ? "status" : "alert"} className={`rounded-medium border p-4 text-sm ${g.reconciled ? "border-success-300 bg-success-50 text-success-800" : "border-danger-300 bg-danger-50 text-danger-800"}`}>
        <p className="font-medium">
          {g.reconciled ? "✓ মিলেছে" : "✗ অমিল আছে"}: ডাক্তার-ভিত্তিক যোগফল {formatBDT(g.rowsTotal)} · ইনভয়েসের মোট ডিসকাউন্ট {formatBDT(g.totalDiscount)}
        </p>
        {!g.sumsEqual ? <p>যোগফল সমান নয়।</p> : null}
        {g.unattributedTotal > 0 ? <p>{formatBDT(g.unattributedTotal)} ডিসকাউন্ট কোনো ডাক্তারের নামে নেই (নীতি লঙ্ঘন)।</p> : null}
        {g.formulaDrift > 0 ? <p>{toBnDigits(g.formulaDrift)}টি ইনভয়েসে ডিসকাউন্টের অঙ্ক সাবটোটালের শতাংশের সাথে মেলে না।</p> : null}
        <p className="mt-1 text-xs opacity-80">বাতিল ইনভয়েস বাদ। এই যোগফল বিলিংয়ের ডাক্তার-ভিত্তিক ডিসকাউন্ট রিপোর্টের (একই সময়, বাতিল বাদে) সাথে সমান হওয়ার কথা।</p>
      </div>

      <p className="text-sm text-default-600">বর্তমান নীতি: {BORNE[settings.discountBorneBy]}{settings.discountBorneBy === "shared" ? ` (ডাক্তারের অংশ ${toBnDigits(settings.doctorSharePercent)}%)` : ""}। “ডাক্তার-বহন” কলাম বর্তমান নীতিতে হিসাব; আগে তৈরি কমিশনে তখনকার নীতি থাকে।</p>

      {g.rows.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">এই সময়ে কোনো ডিসকাউন্ট নেই।</p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>{["ডাক্তার", "ইনভয়েস", "সাবটোটাল", "ডিসকাউন্ট", "ডাক্তার-বহন"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {g.rows.map((r) => (
                <tr key={r.doctorId || "none"} className={`border-b border-default-100 ${r.unattributed ? "bg-danger-50" : ""}`}>
                  <td className="px-4 py-3">{r.doctorName}</td>
                  <td className="px-4 py-3">{toBnDigits(r.invoices)}</td>
                  <td className="px-4 py-3">{formatBDT(r.subtotal)}</td>
                  <td className="px-4 py-3 font-medium">{formatBDT(r.discountTotal)}</td>
                  <td className="px-4 py-3">{r.unattributed ? "-" : formatBDT(r.doctorBorne)}</td>
                </tr>
              ))}
              <tr className="bg-default-50 font-semibold">
                <td className="px-4 py-3">মোট</td><td className="px-4 py-3">{toBnDigits(g.invoiceCount)}</td><td className="px-4 py-3" /><td className="px-4 py-3">{formatBDT(g.rowsTotal)}</td><td className="px-4 py-3" />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
