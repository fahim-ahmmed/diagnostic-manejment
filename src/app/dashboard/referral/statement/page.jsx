import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { listReferrers, loadStatement } from "@/lib/referral/service.js";
import { isValidDateString, monthRange, todayDhaka } from "@/lib/accounts/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import PrintBar from "@/components/PrintBar.jsx";
import SubNav from "@/components/referral/SubNav.jsx";

export const metadata = { title: "কমিশন স্টেটমেন্ট" };
const STATUS = { due: "বকেয়া", paid: "পরিশোধিত" };
const TYPE = { doctor: "ডাক্তার", agent: "এজেন্ট", pro: "PRO" };
const input = "rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary";

export default async function StatementPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "referral.view" });
  const sp = await searchParams;
  const referrerId = /^[a-f0-9]{24}$/i.test(sp?.referrerId || "") ? sp.referrerId : "";
  const def = monthRange(todayDhaka().slice(0, 7));
  let from = isValidDateString(sp?.from) ? sp.from : def.from;
  let to = isValidDateString(sp?.to) ? sp.to : def.to;
  if (from > to) [from, to] = [to, from];

  const referrers = await listReferrers(clinicId, {});
  let st = null;
  let clinic = null;
  if (referrerId) {
    [st, clinic] = await Promise.all([loadStatement(clinicId, { referrerId, from, to }), connectDB().then(() => Clinic.findById(clinicId).lean())]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-col gap-6">
        <h1 className="text-2xl font-semibold">কমিশন স্টেটমেন্ট</h1>
        <SubNav current="/dashboard/referral/statement" />
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
          <label className="flex flex-col gap-1"><span className="font-medium">রেফারার</span>
            <select name="referrerId" defaultValue={referrerId} className={input}>
              <option value="">— বাছুন —</option>
              {referrers.map((r) => <option key={String(r._id)} value={String(r._id)}>{r.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1"><span className="font-medium">থেকে</span><input type="date" name="from" defaultValue={from} className={input} /></label>
          <label className="flex flex-col gap-1"><span className="font-medium">পর্যন্ত</span><input type="date" name="to" defaultValue={to} className={input} /></label>
          <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
        </form>
      </div>

      {st ? (
        <>
          <style>{`@page { size: A4; margin: 12mm; }`}</style>
          <PrintBar backHref="/dashboard/referral" backLabel="কমিশন তালিকায় ফিরুন" />
          <article className="mx-auto w-full max-w-[190mm] bg-white p-6 text-sm text-black shadow-sm print:p-0 print:shadow-none">
            <header className="mb-4 border-b border-black pb-3 text-center">
              <p className="text-lg font-bold" style={{ color: clinic?.theme?.primaryColor }}>{clinic?.name}</p>
              {clinic?.contact?.address ? <p className="text-xs">{clinic.contact.address}</p> : null}
              <p className="mt-2 text-base font-semibold">কমিশন স্টেটমেন্ট</p>
            </header>
            <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt>নাম:</dt><dd>{st.referrer.name} ({TYPE[st.referrer.type]})</dd>
              {st.referrer.phone ? (<><dt>ফোন:</dt><dd>{st.referrer.phone}</dd></>) : null}
              <dt>সময়:</dt><dd>{formatDateBn(st.from)} – {formatDateBn(st.to)}</dd>
            </dl>

            {st.lines.length === 0 ? <p className="py-6 text-center">এই সময়ে কোনো কমিশন নেই।</p> : (
              <table className="mb-4 w-full border-collapse text-left">
                <thead>
                  <tr className="border-y border-black">
                    {["তারিখ", "ইনভয়েস", "বেস", "কমিশন", "ডিসকাউন্ট কর্তন", "সমন্বয়", "নেট", "অবস্থা"].map((h) => <th key={h} className="px-2 py-1 font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {st.lines.map((l) => (
                    <tr key={l.id} className="border-b border-default-300">
                      <td className="px-2 py-1">{formatDateBn(l.date)}</td>
                      <td className="px-2 py-1 font-mono text-xs">{l.invoiceNo}</td>
                      <td className="px-2 py-1">{formatBDT(l.base)}</td>
                      <td className="px-2 py-1">{formatBDT(l.grossAmount)}</td>
                      <td className="px-2 py-1">{l.discountDeduction ? `− ${formatBDT(l.discountDeduction)}` : "-"}</td>
                      <td className="px-2 py-1">{l.adjustment ? formatBDT(l.adjustment) : "-"}</td>
                      <td className="px-2 py-1 font-medium">{formatBDT(l.net)}</td>
                      <td className="px-2 py-1">{STATUS[l.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {st.recoveryLines.length ? (
              <table className="mb-4 w-full border-collapse text-left">
                <thead><tr className="border-y border-black"><th className="px-2 py-1 font-semibold">কর্তনযোগ্য (বকেয়া)</th><th className="px-2 py-1 font-semibold">ইনভয়েস</th><th className="px-2 py-1 font-semibold">টাকা</th></tr></thead>
                <tbody>
                  {st.recoveryLines.map((r) => (
                    <tr key={r.recoveryId} className="border-b border-default-300">
                      <td className="px-2 py-1">{r.label}</td><td className="px-2 py-1 font-mono text-xs">{r.invoiceNo}</td><td className="px-2 py-1">− {formatBDT(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}

            <dl className="ml-auto grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1">
              <dt>মোট কমিশন ({toBnDigits(st.totals.count)}টি)</dt><dd className="text-right">{formatBDT(st.totals.grossCommission)}</dd>
              <dt>ডিসকাউন্ট কর্তন</dt><dd className="text-right">− {formatBDT(st.totals.discountDeduction)}</dd>
              <dt>রিফান্ড সমন্বয়</dt><dd className="text-right">{formatBDT(st.totals.adjustments)}</dd>
              <dt className="border-t border-black pt-1">নেট কমিশন</dt><dd className="border-t border-black pt-1 text-right">{formatBDT(st.totals.netCommission)}</dd>
              <dt>ইতিমধ্যে পরিশোধিত</dt><dd className="text-right">− {formatBDT(st.totals.alreadyPaid)}</dd>
              <dt>বকেয়া কমিশন</dt><dd className="text-right">{formatBDT(st.totals.dueCommission)}</dd>
              <dt>অন্যান্য কর্তন/ফেরতযোগ্য</dt><dd className="text-right">− {formatBDT(st.totals.recoveries)}</dd>
              <dt className="border-t-2 border-black pt-1 text-base font-bold">নেট পরিশোধযোগ্য</dt>
              <dd className="border-t-2 border-black pt-1 text-right text-base font-bold">{formatBDT(st.totals.netPayable)}</dd>
            </dl>
            <p className="mt-10 flex justify-between text-xs"><span>গ্রহীতার স্বাক্ষর</span><span>অনুমোদনকারীর স্বাক্ষর</span></p>
          </article>
        </>
      ) : (
        <p className="no-print text-sm text-default-500">রেফারার বাছলে স্টেটমেন্ট দেখা ও ছাপা যাবে।</p>
      )}
    </div>
  );
}
