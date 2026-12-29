import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { hasModules } from "@/lib/inpatient/route.js";
import { listDeliveries } from "@/lib/inpatient/delivery-service.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { BABY_OUTCOME_LABELS, DELIVERY_TYPE_LABELS, STATUTORY_BIRTH_NOTICE } from "@/lib/inpatient/constants.js";

export const metadata = { title: "প্রসূতি ও ডেলিভারি" };

export default async function DeliveryPage({ searchParams }) {
  const { clinic, clinicId, role } = await requireClinicPage({ permission: "delivery.view" });
  if (!hasModules(clinic, ["inpatient", "delivery"])) notFound();
  const canWrite = hasPermission(role, "delivery.write");
  const sp = await searchParams;
  const q = (sp?.q || "").trim();
  const type = sp?.type || "";

  await connectDB();
  const { deliveries } = await listDeliveries(clinicId, { q, type: type || undefined });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">প্রসূতি ও ডেলিভারি রেকর্ড</h1>
        {canWrite ? (
          <Link href="/dashboard/delivery/new" className="rounded-medium bg-primary px-3 py-2 text-sm text-white">নতুন ডেলিভারি রেকর্ড</Link>
        ) : null}
      </div>

      <p className="rounded-medium border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
        {STATUTORY_BIRTH_NOTICE}
      </p>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">খুঁজুন</span>
          <input name="q" defaultValue={q} placeholder="মায়ের নাম, ফোন, ভর্তি নং" className="rounded-medium border border-default-200 px-3 py-2 outline-none focus:border-primary" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">ধরন</span>
          <select name="type" defaultValue={type} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">সব</option>
            <option value="normal">নরমাল ডেলিভারি</option>
            <option value="c_section">সিজারিয়ান (C-section)</option>
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
      </form>

      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>
              <th className="px-4 py-3 font-medium">তারিখ</th>
              <th className="px-4 py-3 font-medium">ভর্তি নং</th>
              <th className="px-4 py-3 font-medium">মা</th>
              <th className="px-4 py-3 font-medium">ধরন</th>
              <th className="px-4 py-3 font-medium">নবজাতক</th>
              <th className="px-4 py-3 text-right font-medium">প্যাকেজ</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {deliveries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-default-500">এখনো কোনো ডেলিভারি রেকর্ড নেই।</td>
              </tr>
            ) : (
              deliveries.map((d) => (
                <tr key={d.id} className="border-b border-default-100 last:border-0">
                  <td className="px-4 py-3 text-xs">{formatDateBn(d.date)}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    <Link href={`/dashboard/inpatient/${d.admissionId}`} className="text-primary hover:underline">{d.admissionNo}</Link>
                  </td>
                  <td className="px-4 py-3">{d.mother?.name}</td>
                  <td className="px-4 py-3">{DELIVERY_TYPE_LABELS[d.type] || d.type}</td>
                  <td className="px-4 py-3 text-xs">
                    {(d.babies || []).map((b, i) => (
                      <span key={i} className="block">
                        {b.gender === "male" ? "ছেলে" : b.gender === "female" ? "মেয়ে" : "অন্যান্য"} · {toBnDigits(b.weightGrams)} গ্রাম ({BABY_OUTCOME_LABELS[b.outcome] || b.outcome})
                      </span>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-right">{formatBDT(d.packagePrice)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/dashboard/delivery/${d.id}/print`} className="text-primary hover:underline">জন্ম ফর্ম প্রিন্ট</Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
