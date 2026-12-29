import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { listCommissions, getMonthSummary, listReferrers } from "@/lib/referral/service.js";
import { effectiveAmount } from "@/lib/referral/lifecycle.js";
import { isValidMonth, isValidDateString, todayDhaka } from "@/lib/accounts/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/referral/SubNav.jsx";

export const metadata = { title: "কমিশন" };

const STATUS = { due: "বকেয়া", paid: "পরিশোধিত", void: "বাতিল" };
const STATUS_CLS = { due: "text-warning-700", paid: "text-success", void: "text-default-400 line-through" };
const input = "rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary";

function href(params, override = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...override })) if (v) qs.set(k, String(v));
  const s = qs.toString();
  return `/dashboard/referral${s ? `?${s}` : ""}`;
}

export default async function CommissionsPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "referral.view" });
  const canPay = hasPermission(role, "referral.pay");
  const sp = await searchParams;
  const referrerId = /^[a-f0-9]{24}$/i.test(sp?.referrerId || "") ? sp.referrerId : "";
  const status = ["due", "paid", "void"].includes(sp?.status) ? sp.status : "";
  const from = isValidDateString(sp?.from) ? sp.from : "";
  const to = isValidDateString(sp?.to) ? sp.to : "";
  const q = (sp?.q || "").trim().slice(0, 60);
  const month = isValidMonth(sp?.month) ? sp.month : todayDhaka().slice(0, 7);
  const page = Math.max(1, Number(sp?.page) || 1);
  const params = { referrerId, status, from, to, q, month };

  const [{ items, total, pages }, summary, referrers] = await Promise.all([
    listCommissions(clinicId, { referrerId, status, from, to, q }, { page }),
    getMonthSummary(clinicId, month),
    listReferrers(clinicId, {}),
  ]);
  const t = summary.totals;
  const csvQs = new URLSearchParams({ format: "csv", ...Object.fromEntries(Object.entries({ referrerId, status, from, to, q }).filter(([, v]) => v)) });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">কমিশন</h1>
        <a href={`/api/v1/commissions?${csvQs}`} className="rounded-medium border border-default-300 px-3 py-2 text-sm hover:border-primary">CSV এক্সপোর্ট</a>
      </div>
      <SubNav current="/dashboard/referral" />

      <section className="rounded-medium border border-default-200 bg-white p-4">
        <form method="get" className="mb-3 flex items-end gap-3 text-sm">
          <label className="flex flex-col gap-1"><span className="font-medium">মাস</span>
            <input type="month" name="month" defaultValue={month} className={input} />
          </label>
          <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
        </form>
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div><p className="text-default-500">মোট কমিশন (সংখ্যা)</p><p className="text-lg font-semibold">{toBnDigits(t.count - t.void)}টি</p></div>
          <div><p className="text-default-500">বকেয়া</p><p className="text-lg font-semibold text-warning-700">{formatBDT(t.dueAmount)}</p></div>
          <div><p className="text-default-500">পরিশোধিত</p><p className="text-lg font-semibold text-success">{formatBDT(t.paidAmount)}</p></div>
          <div><p className="text-default-500">ডিসকাউন্ট কর্তন</p><p className="text-lg font-semibold">{formatBDT(t.discountDeduction)}</p></div>
        </div>
        {summary.byReferrer.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-default-200 text-default-600"><tr><th className="py-2 pr-4 font-medium">রেফারার (এই মাস)</th><th className="py-2 pr-4 font-medium">সংখ্যা</th><th className="py-2 pr-4 font-medium">বকেয়া</th><th className="py-2 pr-4 font-medium">পরিশোধিত</th><th /></tr></thead>
              <tbody>
                {summary.byReferrer.map((r) => (
                  <tr key={r.referrerId} className="border-b border-default-100 last:border-0">
                    <td className="py-2 pr-4">{r.referrerName}</td>
                    <td className="py-2 pr-4">{toBnDigits(r.count)}</td>
                    <td className="py-2 pr-4">{formatBDT(r.dueAmount)}</td>
                    <td className="py-2 pr-4">{formatBDT(r.paidAmount)}</td>
                    <td className="space-x-3 py-2 text-right">
                      <Link href={`/dashboard/referral/statement?referrerId=${r.referrerId}&from=${month}-01`} className="text-primary hover:underline">স্টেটমেন্ট</Link>
                      {canPay ? <Link href={`/dashboard/referral/payout?referrerId=${r.referrerId}`} className="text-primary hover:underline">পেআউট</Link> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <input type="hidden" name="month" value={month} />
        <label className="flex flex-col gap-1"><span className="font-medium">রেফারার</span>
          <select name="referrerId" defaultValue={referrerId} className={input}>
            <option value="">সব</option>
            {referrers.map((r) => <option key={String(r._id)} value={String(r._id)}>{r.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className="font-medium">অবস্থা</span>
          <select name="status" defaultValue={status} className={input}>
            <option value="">সব</option><option value="due">বকেয়া</option><option value="paid">পরিশোধিত</option><option value="void">বাতিল</option>
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className="font-medium">থেকে</span><input type="date" name="from" defaultValue={from} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-medium">পর্যন্ত</span><input type="date" name="to" defaultValue={to} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-medium">ইনভয়েস নং</span><input name="q" defaultValue={q} className={input} /></label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
        {referrerId || status || from || to || q ? <Link href={href({ month })} className="px-2 py-2 text-default-600 hover:text-primary">রিসেট</Link> : null}
      </form>

      {items.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো কমিশন নেই। ইনভয়েসে রেফারার বাছলে এখানে কমিশন তৈরি হবে।</p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>
                {["তারিখ", "ইনভয়েস", "রেফারার", "বেস", "কমিশন", "ডিসকাউন্ট কর্তন", "নেট", "অবস্থা"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={String(c._id)} className="border-b border-default-100 last:border-0">
                  <td className="px-4 py-3">{formatDateBn(c.date)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{c.invoiceNo}</td>
                  <td className="px-4 py-3">{c.referrerName}</td>
                  <td className="px-4 py-3">{formatBDT(c.base)}</td>
                  <td className="px-4 py-3">{formatBDT(c.grossAmount)}</td>
                  <td className="px-4 py-3">
                    {c.discountDeduction ? `− ${formatBDT(c.discountDeduction)}` : "-"}
                    {c.recoveries?.some((r) => r.kind === "discount_doctor") ? (
                      <span className="block text-xs text-default-500">ডা. {c.discountDoctorName}: {formatBDT(c.discountShare)} (আলাদা)</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-medium">{formatBDT(effectiveAmount(c))}</td>
                  <td className={`px-4 py-3 ${STATUS_CLS[c.status]}`}>
                    {STATUS[c.status]}
                    {c.recoveries?.some((r) => r.kind === "clawback" && r.status === "pending") ? <span className="block text-xs text-danger">ফেরতযোগ্য বাকি</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href(params, { page: page - 1 })} className="text-primary hover:underline">← আগের পাতা</Link> : <span />}
          <span className="text-default-500">পাতা {toBnDigits(page)} / {toBnDigits(pages)} · মোট {toBnDigits(total)}টি</span>
          {page < pages ? <Link href={href(params, { page: page + 1 })} className="text-primary hover:underline">পরের পাতা →</Link> : <span />}
        </div>
      ) : null}
    </div>
  );
}
