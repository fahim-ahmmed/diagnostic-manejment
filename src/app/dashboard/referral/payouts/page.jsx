import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { listPayouts, listReferrers } from "@/lib/referral/service.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/referral/SubNav.jsx";

export const metadata = { title: "পেআউটের ইতিহাস" };
const METHOD = { cash: "নগদ", bkash: "বিকাশ", nagad: "নগদ (Nagad)", bank: "ব্যাংক", card: "কার্ড" };

export default async function PayoutsPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "referral.view" });
  const sp = await searchParams;
  const referrerId = /^[a-f0-9]{24}$/i.test(sp?.referrerId || "") ? sp.referrerId : "";
  const page = Math.max(1, Number(sp?.page) || 1);
  const [{ items, pages }, referrers] = await Promise.all([listPayouts(clinicId, { referrerId: referrerId || undefined, page }), listReferrers(clinicId, {})]);
  const link = (p) => `/dashboard/referral/payouts?${new URLSearchParams({ ...(referrerId ? { referrerId } : {}), page: String(p) })}`;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">পেআউটের ইতিহাস</h1>
      <SubNav current="/dashboard/referral/payouts" />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">রেফারার</span>
          <select name="referrerId" defaultValue={referrerId} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">সব</option>
            {referrers.map((r) => <option key={String(r._id)} value={String(r._id)}>{r.name}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
      </form>
      {items.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো পেআউট নেই।</p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>{["তারিখ", "রেফারার", "কমিশন", "কর্তন", "নেট পরিশোধ", "পদ্ধতি", "কমিশন সংখ্যা", "নোট", "দিয়েছেন"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={String(p._id)} className="border-b border-default-100 last:border-0">
                  <td className="px-4 py-3">{formatDateBn(p.date)}</td>
                  <td className="px-4 py-3">{p.referrerName}</td>
                  <td className="px-4 py-3">{formatBDT(p.gross)}</td>
                  <td className="px-4 py-3">{p.deductions ? `− ${formatBDT(p.deductions)}` : "-"}</td>
                  <td className="px-4 py-3 font-medium">{formatBDT(p.amount)}</td>
                  <td className="px-4 py-3">{METHOD[p.method] ?? p.method}</td>
                  <td className="px-4 py-3">{toBnDigits(p.commissionIds?.length ?? 0)}</td>
                  <td className="px-4 py-3">{p.note || "-"}</td>
                  <td className="px-4 py-3">{p.paidByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={link(page - 1)} className="text-primary hover:underline">← আগের পাতা</Link> : <span />}
          <span className="text-default-500">পাতা {toBnDigits(page)} / {toBnDigits(pages)}</span>
          {page < pages ? <Link href={link(page + 1)} className="text-primary hover:underline">পরের পাতা →</Link> : <span />}
        </div>
      ) : null}
    </div>
  );
}
