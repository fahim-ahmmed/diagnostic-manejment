import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { listReferrers } from "@/lib/referral/service.js";
import { toBnDigits } from "@/lib/money.js";
import SubNav from "@/components/referral/SubNav.jsx";
import ToggleActive from "@/components/ToggleActive.jsx";

export const metadata = { title: "রেফারার" };
const TYPE = { doctor: "ডাক্তার", agent: "এজেন্ট", pro: "PRO" };

export default async function ReferrersPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "referral.view" });
  const canManage = hasPermission(role, "referral.manage");
  const sp = await searchParams;
  const q = (sp?.q || "").trim().slice(0, 60);
  const type = ["doctor", "agent", "pro"].includes(sp?.type) ? sp.type : "";
  const list = await listReferrers(clinicId, { q: q || undefined, type: type || undefined });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">রেফারার</h1>
        {canManage ? <Link href="/dashboard/referral/referrers/new" className="rounded-medium bg-primary px-3 py-2 text-sm text-white">নতুন রেফারার</Link> : null}
      </div>
      <SubNav current="/dashboard/referral/referrers" />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">খুঁজুন</span>
          <input name="q" defaultValue={q} placeholder="নাম বা ফোন" className="rounded-medium border border-default-200 px-3 py-2" />
        </label>
        <label className="flex flex-col gap-1"><span className="font-medium">ধরন</span>
          <select name="type" defaultValue={type} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">সব</option><option value="doctor">ডাক্তার</option><option value="agent">এজেন্ট</option><option value="pro">PRO</option>
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
      </form>

      {list.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো রেফারার নেই।</p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>{["নাম", "ধরন", "ফোন", "ডিফল্ট %", "বিশেষ রুল", "অবস্থা"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}{canManage ? <th className="px-4 py-3" /> : null}</tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const id = String(r._id);
                const rule = r.commissionRule ?? {};
                const special = (rule.byCategory?.length ?? 0) + (rule.byTest?.length ?? 0) + (rule.flat?.length ?? 0);
                return (
                  <tr key={id} className={`border-b border-default-100 last:border-0 ${r.active ? "" : "text-default-400"}`}>
                    <td className="px-4 py-3">{r.name}</td>
                    <td className="px-4 py-3">{TYPE[r.type]}</td>
                    <td className="px-4 py-3">{r.phone || "-"}</td>
                    <td className="px-4 py-3">{toBnDigits(rule.defaultPercent ?? 0)}%</td>
                    <td className="px-4 py-3">{special ? `${toBnDigits(special)}টি` : "-"}</td>
                    <td className="px-4 py-3">{r.active ? "সক্রিয়" : "নিষ্ক্রিয়"}</td>
                    {canManage ? (
                      <td className="space-x-4 whitespace-nowrap px-4 py-3 text-right">
                        <Link href={`/dashboard/referral/referrers/${id}`} className="text-primary hover:underline">এডিট</Link>
                        <ToggleActive url={`/api/v1/referrers/${id}`} active={r.active} />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
