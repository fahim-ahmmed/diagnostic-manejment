import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Doctor from "@/lib/models/Doctor.js";
import { getAdmissionDetail, listBeds } from "@/lib/inpatient/service.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn, todayDhaka } from "@/lib/opd/dates.js";
import { formatAge } from "@/lib/patients/age.js";
import { ADMISSION_STATUS_LABELS, CHARGE_TYPE_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/inpatient/constants.js";
import AdmissionActions from "@/components/inpatient/AdmissionActions.jsx";

export const metadata = { title: "ভর্তির বিস্তারিত" };

export default async function AdmissionDetailPage({ params }) {
  const { clinicId, role } = await requireClinicPage({ permission: "inpatient.view" });
  const { id } = await params;
  await connectDB();

  let detail;
  try {
    detail = await getAdmissionDetail(clinicId, id);
  } catch {
    notFound();
  }

  const [availableBeds, doctors] = await Promise.all([
    listBeds(clinicId, { status: "available", active: true }),
    scoped(Doctor, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
  ]);

  const data = JSON.parse(JSON.stringify(detail));
  const { admission: adm, stays, billPreview } = data;
  const docList = doctors.map((d) => ({ id: String(d._id), name: d.name }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">ভর্তি <span className="font-mono text-xl">{adm.admissionNo}</span></h1>
          <p className="text-sm text-default-500">
            ভর্তি: {formatDateBn(todayDhaka(new Date(adm.admittedAt)))} · বেড: {adm.bedLabel} · ডাক্তার: {adm.doctorName} ·{" "}
            <span className="font-medium text-default-800">{ADMISSION_STATUS_LABELS[adm.status] || adm.status}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {adm.status !== "admitted" ? (
            <Link href={`/dashboard/inpatient/${adm.id}/discharge/print`} className="rounded-medium bg-primary px-3 py-2 text-white">
              ডিসচার্জ সামারি ও বিল প্রিন্ট
            </Link>
          ) : null}
          <Link href="/dashboard/inpatient" className="rounded-medium border border-default-300 px-3 py-2 hover:border-primary">তালিকা</Link>
        </div>
      </div>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 text-sm md:grid-cols-2">
        <div>
          <p className="font-medium">{adm.patient?.name} <span className="font-mono text-xs text-default-500">{adm.patient?.patientNo}</span></p>
          <p className="text-default-500">{formatAge(adm.patient?.age, adm.patient?.ageUnit)}{adm.patient?.phone ? ` · ${adm.patient.phone}` : ""}</p>
          {adm.provisionalDiagnosis ? <p className="mt-1">প্রাথমিক নির্ণয়: {adm.provisionalDiagnosis}</p> : null}
        </div>
        <div className="text-default-600">
          {adm.guardian?.name ? <p>অভিভাবক: {adm.guardian.name}{adm.guardian.relation ? ` (${adm.guardian.relation})` : ""}{adm.guardian.phone ? ` · ${adm.guardian.phone}` : ""}</p> : null}
          {adm.finalInvoiceNo ? <p className="font-medium text-primary">চূড়ান্ত ইনভয়েস: {adm.finalInvoiceNo}</p> : null}
          {adm.note ? <p>নোট: {adm.note}</p> : null}
        </div>
      </section>

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <h2 className="mb-3 font-semibold">বেড ভাড়ার হিসাব ({toBnDigits(stays.totalDays)} দিন · {formatBDT(stays.totalBedCharge)})</h2>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>
              <th className="px-3 py-2">বেড</th>
              <th className="px-3 py-2">সময়কাল</th>
              <th className="px-3 py-2 text-right">দিন</th>
              <th className="px-3 py-2 text-right">দৈনিক হার</th>
              <th className="px-3 py-2 text-right">মোট</th>
            </tr>
          </thead>
          <tbody>
            {stays.rows.map((r, i) => (
              <tr key={i} className="border-b border-default-100 last:border-0">
                <td className="px-3 py-2">{r.bedLabel}</td>
                <td className="px-3 py-2 text-xs">{formatDateBn(r.fromDate)} – {formatDateBn(r.toDate)}</td>
                <td className="px-3 py-2 text-right">{toBnDigits(r.days)}</td>
                <td className="px-3 py-2 text-right">{formatBDT(r.dailyCharge)}</td>
                <td className="px-3 py-2 text-right">{formatBDT(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-medium border border-default-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">অন্যান্য চার্জ ({formatBDT(billPreview.manualChargesTotal)})</h2>
          {(adm.charges || []).length === 0 ? (
            <p className="text-sm text-default-500">কোনো ম্যানুয়াল চার্জ নেই।</p>
          ) : (
            <ul className="divide-y divide-default-100 text-sm">
              {adm.charges.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <b>{c.name}</b> <span className="text-xs text-default-400">{CHARGE_TYPE_LABELS[c.type] || c.type}</span>
                    <span className="block text-xs text-default-500">{formatDateBn(c.date)} · {toBnDigits(c.qty || 1)} × {formatBDT(c.amount)}</span>
                  </span>
                  <span className="font-medium">{formatBDT(c.amount * (c.qty || 1))}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-medium border border-default-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">অগ্রিম জমা ({formatBDT(billPreview.advancesTotal)})</h2>
          {(adm.advances || []).length === 0 ? (
            <p className="text-sm text-default-500">কোনো অগ্রিম জমা নেই।</p>
          ) : (
            <ul className="divide-y divide-default-100 text-sm">
              {adm.advances.map((a) => (
                <li key={a.id || a.receiptNo} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-mono text-xs">{a.receiptNo}</span> · {PAYMENT_METHOD_LABELS[a.method] || a.method}
                    <span className="block text-xs text-default-500">{formatDateBn(a.date)} · {a.byName}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <b>{formatBDT(a.amount)}</b>
                    <Link href={`/dashboard/inpatient/${adm.id}/advances/${encodeURIComponent(a.receiptNo)}/print`} className="text-xs text-primary hover:underline">রসিদ</Link>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {(adm.transfers || []).length > 0 ? (
        <section className="rounded-medium border border-default-200 bg-white p-5 text-sm">
          <h2 className="mb-2 font-semibold">বেড স্থানান্তরের ইতিহাস</h2>
          <ul className="divide-y divide-default-100">
            {adm.transfers.map((t) => (
              <li key={t.id} className="py-2">
                {t.fromBedLabel} → <b>{t.toBedLabel}</b> ({formatDateBn(todayDhaka(new Date(t.transferredAt)))})
                {t.reason ? ` · কারণ: ${t.reason}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AdmissionActions
        admission={adm}
        billPreview={billPreview}
        availableBeds={JSON.parse(JSON.stringify(availableBeds))}
        doctors={docList}
        canWrite={hasPermission(role, "inpatient.write")}
        canManage={hasPermission(role, "inpatient.manage")}
      />
    </div>
  );
}
