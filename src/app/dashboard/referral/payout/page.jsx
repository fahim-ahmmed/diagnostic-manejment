import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { getPayable, listReferrers } from "@/lib/referral/service.js";
import { effectiveAmount } from "@/lib/referral/lifecycle.js";
import { toBnDigits } from "@/lib/money.js";
import SubNav from "@/components/referral/SubNav.jsx";
import PayoutForm from "@/components/referral/PayoutForm.jsx";

export const metadata = { title: "কমিশন পেআউট" };

export default async function PayoutPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "referral.pay" });
  const sp = await searchParams;
  const referrerId = /^[a-f0-9]{24}$/i.test(sp?.referrerId || "") ? sp.referrerId : "";

  const referrers = await listReferrers(clinicId, {});
  let body = null;
  if (referrerId) {
    const p = await getPayable(clinicId, referrerId);
    const due = p.due.map((c) => ({
      id: String(c._id), invoiceNo: c.invoiceNo, date: c.date, grossAmount: c.grossAmount,
      discountDeduction: c.discountDeduction ?? 0, adjustment: c.adjustment ?? 0, net: effectiveAmount(c),
    }));
    body = (
      <>
        <p className="text-sm text-default-600">
          {p.referrer.name} · বকেয়া কমিশন {toBnDigits(due.length)}টি ·{" "}
          <Link href={`/dashboard/referral/statement?referrerId=${referrerId}`} className="text-primary hover:underline">স্টেটমেন্ট দেখুন</Link>
        </p>
        {due.length === 0 ? (
          <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো বকেয়া কমিশন নেই।</p>
        ) : (
          <PayoutForm referrerId={referrerId} referrerName={p.referrer.name} due={due} recoveries={JSON.parse(JSON.stringify(p.recoveries))} />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">কমিশন পেআউট</h1>
      <SubNav current="/dashboard/referral/payout" />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">রেফারার</span>
          <select name="referrerId" defaultValue={referrerId} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">— বাছুন —</option>
            {referrers.map((r) => <option key={String(r._id)} value={String(r._id)}>{r.name}{r.active ? "" : " (নিষ্ক্রিয়)"}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
      </form>
      {body ?? <p className="text-sm text-default-500">রেফারার বাছলে তার বকেয়া কমিশন দেখা যাবে। এক পেআউটে কেবল একজন রেফারার।</p>}
    </div>
  );
}
