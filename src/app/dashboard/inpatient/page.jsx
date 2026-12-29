import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { getBedOverview, listAdmissions } from "@/lib/inpatient/service.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { ADMISSION_STATUS_LABELS, BED_TYPE_LABELS } from "@/lib/inpatient/constants.js";

export const metadata = { title: "রুম, কেবিন ও বেড বুকিং" };

function daysBetween(admittedAt) {
  if (!admittedAt) return 1;
  const ms = Date.now() - new Date(admittedAt).getTime();
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export default async function InpatientPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "inpatient.view" });
  const canWrite = hasPermission(role, "inpatient.write") && role !== "clinic_admin";
  const isManager = role === "clinic_admin";
  const sp = await searchParams;
  const q = (sp?.q || "").trim();
  const status = sp?.status || "admitted";
  const page = Math.max(1, Number(sp?.page) || 1);

  await connectDB();
  const [overview, list] = await Promise.all([
    getBedOverview(clinicId),
    listAdmissions(clinicId, { status: status === "all" ? undefined : status, q, page, limit: 50 }),
  ]);

  const cabinGroups = overview.wards.filter((g) => g.ward.type === "cabin");
  const wardGroups = overview.wards.filter((g) => g.ward.type !== "cabin");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">রুম, কেবিন ও বেড বুকিং</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            কোন কেবিন বা বেড ফাঁকা আছে আর কোনটা বুকড, দৈনিক ভাড়া ও কত দিন ধরে ভর্তি আছে সব এক নজরে দেখুন।
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {isManager ? (
            <Link href="/dashboard/inpatient/wards" className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800">
              কেবিন ও বেড সেটআপ করুন
            </Link>
          ) : null}
          {canWrite ? (
            <Link href="/dashboard/inpatient/new" className="rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-800">
              + নতুন বেড / কেবিন বুকিং
            </Link>
          ) : null}
        </div>
      </div>

      {/* সামারি কার্ড */}
      <section className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">মোট কেবিন ও বেড</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{toBnDigits(overview.summary.total)}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
          <p className="text-xs font-semibold text-emerald-700">ফাঁকা আছে (বুক করা যাবে)</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-800">{toBnDigits(overview.summary.available)}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
          <p className="text-xs font-semibold text-rose-700">বুকড / রোগী ভর্তি</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-800">{toBnDigits(overview.summary.occupied)}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
          <p className="text-xs font-semibold text-amber-700">পরিষ্কার চলছে</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-800">{toBnDigits(overview.summary.cleaning)}</p>
        </div>
      </section>

      {/* ১. কেবিন বোর্ড */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-slate-900">কেবিন বোর্ড (AC / Non-AC)</h2>
        {cabinGroups.length === 0 ? (
          <p className="text-sm text-slate-500">এখনো কোনো কেবিন সেট করা হয়নি। ম্যানেজার “রুম, কেবিন ও বেড” থেকে কেবিন সেট করবেন।</p>
        ) : (
          <div className="flex flex-col gap-4">
            {cabinGroups.map(({ ward, beds }) => (
              <div key={ward.id}>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {ward.floor || ward.name}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {beds.map((b) => {
                    const days = b.admission ? daysBetween(b.admission.admittedAt) : 0;
                    const estTotal = days * (b.dailyCharge || 0);
                    return (
                      <div
                        key={b.id}
                        className={`flex flex-col justify-between rounded-2xl border p-4 ${
                          b.status === "occupied"
                            ? "border-rose-300 bg-rose-50/70"
                            : b.status === "cleaning"
                            ? "border-amber-200 bg-amber-50/60"
                            : "border-emerald-300 bg-emerald-50/50"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900">কেবিন {b.number}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                b.status === "occupied"
                                  ? "bg-rose-600 text-white"
                                  : b.status === "cleaning"
                                  ? "bg-amber-500 text-white"
                                  : "bg-emerald-600 text-white"
                              }`}
                            >
                              {b.status === "occupied" ? "বুকড" : b.status === "cleaning" ? "পরিষ্কার" : "ফাঁকা"}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-slate-600">
                            {BED_TYPE_LABELS[b.type] || "কেবিন"} · <strong className="text-teal-800">{formatBDT(b.dailyCharge)}/দিন</strong>
                          </div>

                          {b.admission ? (
                            <div className="mt-3 rounded-xl bg-white/90 p-2.5 text-xs">
                              <Link href={`/dashboard/inpatient/${b.admission.id}`} className="font-bold text-slate-900 hover:text-teal-700 hover:underline">
                                {b.admission.patient?.name}
                              </Link>
                              <div className="mt-0.5 text-[11px] text-slate-600">
                                বুকিং: <strong>{toBnDigits(days)} দিন</strong> · আনুমানিক: <strong>{formatBDT(estTotal)}</strong>
                              </div>
                            </div>
                          ) : null}
                        </div>

                        {b.status === "available" && canWrite ? (
                          <Link
                            href={`/dashboard/inpatient/new?bedId=${b.id}`}
                            className="mt-3 block w-full rounded-xl bg-emerald-700 py-2 text-center text-xs font-bold text-white transition hover:bg-emerald-800"
                          >
                            + এই কেবিন বুক করুন
                          </Link>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ২. ওয়ার্ড ও রুমের বেড বোর্ড */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-slate-900">ওয়ার্ড ও রুমের বেড বোর্ড</h2>
        {wardGroups.length === 0 ? (
          <p className="text-sm text-slate-500">এখনো কোনো ওয়ার্ড বা বেড সেট করা হয়নি।</p>
        ) : (
          <div className="flex flex-col gap-5">
            {wardGroups.map(({ ward, beds }) => (
              <div key={ward.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  {ward.name} {ward.floor ? <span className="text-teal-700">({ward.floor})</span> : null}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {beds.map((b) => {
                    const days = b.admission ? daysBetween(b.admission.admittedAt) : 0;
                    const estTotal = days * (b.dailyCharge || 0);
                    return (
                      <div
                        key={b.id}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 text-xs ${
                          b.status === "occupied"
                            ? "border-rose-300 bg-rose-50"
                            : b.status === "cleaning"
                            ? "border-amber-200 bg-amber-50"
                            : "border-emerald-300 bg-white"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{b.number}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                b.status === "occupied"
                                  ? "bg-rose-600 text-white"
                                  : b.status === "cleaning"
                                  ? "bg-amber-500 text-white"
                                  : "bg-emerald-600 text-white"
                              }`}
                            >
                              {b.status === "occupied" ? "বুকড" : b.status === "cleaning" ? "পরিষ্কার" : "ফাঁকা"}
                            </span>
                          </div>
                          <div className="mt-1 font-bold text-teal-800">{formatBDT(b.dailyCharge)} / দিন</div>
                          {b.admission ? (
                            <div className="mt-2 rounded-lg bg-white/90 p-2">
                              <Link href={`/dashboard/inpatient/${b.admission.id}`} className="font-bold text-slate-900 hover:text-teal-700 hover:underline">
                                {b.admission.patient?.name}
                              </Link>
                              <div className="mt-0.5 text-[11px] text-slate-600">
                                {toBnDigits(days)} দিন · {formatBDT(estTotal)}
                              </div>
                            </div>
                          ) : null}
                        </div>
                        {b.status === "available" && canWrite ? (
                          <Link
                            href={`/dashboard/inpatient/new?bedId=${b.id}`}
                            className="mt-3 block w-full rounded-lg bg-emerald-700 py-1.5 text-center text-[11px] font-bold text-white transition hover:bg-emerald-800"
                          >
                            + বুক করুন
                          </Link>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ভর্তি রোগীদের তালিকা */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-800">ভর্তি ও বুকিং তালিকা</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-white text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">ভর্তি নং</th>
                <th className="px-4 py-3 font-semibold">রোগী</th>
                <th className="px-4 py-3 font-semibold">রুম / বেড</th>
                <th className="px-4 py-3 font-semibold">ভর্তি তারিখ ও দিন</th>
                <th className="px-4 py-3 font-semibold">অগ্রিম / বিল</th>
                <th className="px-4 py-3 font-semibold">অবস্থা</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.admissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">কোনো ভর্তি রেকর্ড নেই।</td>
                </tr>
              ) : (
                list.admissions.map((a) => {
                  const days = daysBetween(a.admittedAt);
                  const adv = (a.advances || []).reduce((s, x) => s + (x.amount || 0), 0);
                  const est = days * (a.dailyCharge || 0);
                  const due = Math.max(0, est - adv);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{a.admissionNo}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{a.patient?.name}</td>
                      <td className="px-4 py-3 text-xs">{a.bedLabel} ({formatBDT(a.dailyCharge)}/দিন)</td>
                      <td className="px-4 py-3 text-xs">
                        {formatDateBn(a.admittedAt)} · <strong>{toBnDigits(days)} দিন</strong>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div>জমা: <strong className="text-emerald-700">{formatBDT(adv)}</strong></div>
                        {due > 0 ? <div className="text-rose-700">বাকি: <strong>{formatBDT(due)}</strong></div> : null}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{ADMISSION_STATUS_LABELS[a.status] || a.status}</td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/dashboard/inpatient/${a.id}`} className="text-xs font-bold text-teal-700 hover:underline">
                          বিস্তারিত / পেমেন্ট →
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
