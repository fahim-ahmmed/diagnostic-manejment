import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { hasModules } from "@/lib/inpatient/route.js";
import { listOtBookings } from "@/lib/inpatient/ot-service.js";
import { formatBDT } from "@/lib/money.js";
import { formatDateBn, todayDhaka } from "@/lib/opd/dates.js";
import { OT_STATUS_LABELS } from "@/lib/inpatient/constants.js";
import OtRowActions from "@/components/inpatient/OtRowActions.jsx";

export const metadata = { title: "অপারেশন থিয়েটার (OT)" };

export default async function OtPage({ searchParams }) {
  const { clinic, clinicId, role } = await requireClinicPage({ permission: "ot.view" });
  if (!hasModules(clinic, ["inpatient", "ot"])) notFound();
  const canManage = hasPermission(role, "ot.manage");
  const sp = await searchParams;
  const date = sp?.date || todayDhaka();
  const status = sp?.status || "";

  await connectDB();
  const bookings = await listOtBookings(clinicId, {
    date: sp?.all === "1" ? undefined : date,
    status: status || undefined,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">অপারেশন থিয়েটার (OT) শিডিউল</h1>
        {canManage ? (
          <Link href={`/dashboard/ot/new?date=${encodeURIComponent(date)}`} className="rounded-medium bg-primary px-3 py-2 text-sm text-white">নতুন OT বুকিং</Link>
        ) : null}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">তারিখ</span>
          <input type="date" name="date" defaultValue={date} className="rounded-medium border border-default-200 px-3 py-2" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">অবস্থা</span>
          <select name="status" defaultValue={status} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">সব</option>
            <option value="scheduled">নির্ধারিত</option>
            <option value="in_progress">চলমান</option>
            <option value="completed">সম্পন্ন</option>
            <option value="cancelled">বাতিল</option>
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
        <Link href="/dashboard/ot?all=1" className="px-2 py-2 text-default-600 hover:text-primary">সব তারিখ</Link>
      </form>

      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>
              <th className="px-4 py-3 font-medium">তারিখ ও সময়</th>
              <th className="px-4 py-3 font-medium">রুম</th>
              <th className="px-4 py-3 font-medium">রোগী / ভর্তি নং</th>
              <th className="px-4 py-3 font-medium">অপারেশন</th>
              <th className="px-4 py-3 font-medium">সার্জন / অ্যানেস্থেটিস্ট</th>
              <th className="px-4 py-3 text-right font-medium">চার্জ</th>
              <th className="px-4 py-3 font-medium">অবস্থা</th>
              {canManage ? <th className="px-4 py-3" /> : null}
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 8 : 7} className="px-4 py-8 text-center text-default-500">এই তারিখে কোনো OT বুকিং নেই।</td>
              </tr>
            ) : (
              bookings.map((b) => (
                <tr key={b.id} className="border-b border-default-100 last:border-0">
                  <td className="px-4 py-3 text-xs">
                    <p>{formatDateBn(b.date)}</p>
                    <p className="font-mono text-default-500">{b.startTime}–{b.endTime}</p>
                  </td>
                  <td className="px-4 py-3 font-medium">{b.otRoom}</td>
                  <td className="px-4 py-3">
                    <p>{b.patient?.name}</p>
                    <Link href={`/dashboard/inpatient/${b.admissionId}`} className="font-mono text-xs text-primary hover:underline">{b.admissionNo}</Link>
                  </td>
                  <td className="px-4 py-3">{b.procedure}</td>
                  <td className="px-4 py-3 text-xs">
                    <p>{b.surgeonName || "-"}</p>
                    {b.anaesthetistName ? <p className="text-default-500">অ্যানেস্থেটিস্ট: {b.anaesthetistName}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-right">{formatBDT(b.chargeAmount)}</td>
                  <td className="px-4 py-3">{OT_STATUS_LABELS[b.status] || b.status}</td>
                  {canManage ? (
                    <td className="px-4 py-3 text-right">
                      <OtRowActions id={b.id} status={b.status} />
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
