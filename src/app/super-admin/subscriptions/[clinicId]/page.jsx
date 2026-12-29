import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db/connect.js";
import { getClinicSubscription } from "@/lib/subscription/service.js";
import { SUB_STATE_LABEL } from "@/lib/subscription/status.js";
import { STATE_BADGE, daysLabel, expiryLabel } from "@/lib/subscription/format.js";
import { PLANS } from "@/lib/config/plans.config.js";
import { formatBDT } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { dhakaDateOf } from "@/lib/subscription/period.js";
import SubscriptionActions from "@/components/subscription/SubscriptionActions.jsx";

export const metadata = { title: "ক্লিনিকের সাবস্ক্রিপশন" };
export const dynamic = "force-dynamic";

const METHOD = { cash: "ক্যাশ", bkash: "বিকাশ", nagad: "নগদ", bank: "ব্যাংক", card: "কার্ড", other: "অন্যান্য" };

export default async function ClinicSubscriptionPage({ params }) {
  const { clinicId } = await params;
  if (!mongoose.isValidObjectId(clinicId)) notFound();
  await connectDB();
  const { clinic, info, history } = await getClinicSubscription(clinicId).catch(() => ({ clinic: null }));
  if (!clinic) notFound();

  const view = JSON.parse(JSON.stringify({ clinicId: clinic.id, status: clinic.status, state: info.state, graceDays: clinic.subscription.graceDays }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/super-admin/subscriptions" className="text-sm text-primary hover:underline">← সাবস্ক্রিপশন তালিকা</Link>
          <h1 className="text-2xl font-semibold">{clinic.name}</h1>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href={`/super-admin/clinics/${clinic.id}`} className="rounded-medium border border-default-300 bg-white px-3 py-2 hover:border-primary">ক্লিনিক এডিট</Link>
          <a href={`/api/super-admin/clinics/${clinic.id}/export`} className="rounded-medium border border-default-300 bg-white px-3 py-2 hover:border-primary">ডেটা এক্সপোর্ট (ZIP)</a>
        </div>
      </div>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 text-sm md:grid-cols-4">
        <div><p className="text-default-500">অবস্থা</p><p><span className={`rounded-full px-2 py-0.5 text-xs ${STATE_BADGE[info.state] || ""}`}>{SUB_STATE_LABEL[info.state]}</span></p></div>
        <div><p className="text-default-500">প্যাকেজ</p><p className="font-medium">{PLANS[clinic.plan]?.label || clinic.plan}</p></div>
        <div><p className="text-default-500">মেয়াদ শেষ</p><p className="font-medium">{expiryLabel(clinic.subscription.expiresAt)} ({daysLabel(info)})</p></div>
        <div><p className="text-default-500">গ্রেস দিন</p><p className="font-medium">{clinic.subscription.graceDays}</p></div>
      </section>

      <SubscriptionActions {...view} />

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">পেমেন্ট ইতিহাস</h2>
        {history.length === 0 ? (
          <p className="rounded-medium border border-dashed border-default-300 bg-white p-6 text-center text-sm text-default-500">এখনো কোনো পেমেন্ট রেকর্ড নেই।</p>
        ) : (
          <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-default-200 bg-default-50 text-default-600">
                <tr>
                  <th className="px-4 py-3 font-medium">তারিখ</th>
                  <th className="px-4 py-3 font-medium">পরিমাণ</th>
                  <th className="px-4 py-3 font-medium">মাধ্যম</th>
                  <th className="px-4 py-3 font-medium">পিরিয়ড</th>
                  <th className="px-4 py-3 font-medium">রেফারেন্স / নোট</th>
                  <th className="px-4 py-3 font-medium">গ্রহণ করেছেন</th>
                </tr>
              </thead>
              <tbody>
                {history.map((p) => (
                  <tr key={p.id} className="border-b border-default-100 last:border-0">
                    <td className="px-4 py-3">{formatDateBn(dhakaDateOf(p.createdAt))}</td>
                    <td className="px-4 py-3 font-medium">{formatBDT(p.amount)}</td>
                    <td className="px-4 py-3">{METHOD[p.method] || p.method}</td>
                    <td className="px-4 py-3">{formatDateBn(p.periodStart)} – {formatDateBn(p.periodEnd)}</td>
                    <td className="px-4 py-3 text-xs">{[p.txnRef, p.note].filter(Boolean).join(" · ") || "-"}</td>
                    <td className="px-4 py-3">{p.receivedByName || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
