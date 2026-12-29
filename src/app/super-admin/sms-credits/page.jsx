import Link from "next/link";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { scoped } from "@/lib/db/scoped.js";
import SmsCreditLedger from "@/lib/models/SmsCreditLedger.js";
import { toBnDigits } from "@/lib/money.js";
import { formatDhakaDateTime } from "@/lib/sms/format.js";
import TopUpForm from "@/components/sms/TopUpForm.jsx";

export const metadata = { title: "SMS ক্রেডিট" };

const REASON = { topup: "টপ-আপ", send: "SMS", refund: "ফেরত", adjust: "সমন্বয়" };

export default async function SmsCreditsPage() {
  await connectDB();
  const clinics = await Clinic.find().select("name slug modules.sms limits.smsCredits").sort({ name: 1 }).lean();
  // ক্লিনিক ধরে ধরে scoped() দিয়ে পড়ি (tenant মডেলে সরাসরি find নয়), তারপর মিলিয়ে সাম্প্রতিক ১৫টা
  const perClinic = await Promise.all(
    clinics.map((c) => scoped(SmsCreditLedger, c._id).find({ reason: "topup" }).sort({ createdAt: -1 }).limit(5).lean())
  );
  const recent = perClinic.flat().sort((a, b) => b.createdAt - a.createdAt).slice(0, 15);
  const nameById = Object.fromEntries(clinics.map((c) => [String(c._id), c.name]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">SMS ক্রেডিট</h1>
        <Link href="/super-admin" className="text-sm text-primary hover:underline">← ক্লিনিকসমূহ</Link>
      </div>

      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>
              <th className="px-4 py-3 font-medium">ক্লিনিক</th>
              <th className="px-4 py-3 font-medium">SMS মডিউল</th>
              <th className="px-4 py-3 font-medium">ব্যালেন্স</th>
              <th className="px-4 py-3 text-right font-medium">ক্রেডিট যোগ</th>
            </tr>
          </thead>
          <tbody>
            {clinics.map((c) => {
              const bal = c.limits?.smsCredits ?? 0;
              return (
                <tr key={String(c._id)} className="border-b border-default-100 align-top last:border-0">
                  <td className="px-4 py-3 font-medium">{c.name}</td>
                  <td className="px-4 py-3">{c.modules?.sms ? "চালু" : <span className="text-default-400">বন্ধ</span>}</td>
                  <td className={`px-4 py-3 ${bal <= 0 ? "text-danger-600" : ""}`}>{toBnDigits(bal)}</td>
                  <td className="px-4 py-3"><TopUpForm clinicId={String(c._id)} clinicName={c.name} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <h2 className="mb-3 text-base font-semibold">সাম্প্রতিক টপ-আপ</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-default-500">এখনো কোনো টপ-আপ নেই।</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {recent.map((r) => (
              <li key={String(r._id)}>
                {formatDhakaDateTime(r.createdAt)} · {nameById[String(r.clinicId)] || "-"} · +{toBnDigits(r.delta)} ({REASON[r.reason]}) → ব্যালেন্স {toBnDigits(r.balanceAfter)}
                {r.byName ? ` · ${r.byName}` : ""}{r.note ? ` · ${r.note}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
