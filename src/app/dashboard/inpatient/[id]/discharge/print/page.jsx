import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { getAdmissionDetail, getDischargeTemplate } from "@/lib/inpatient/service.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn, todayDhaka } from "@/lib/opd/dates.js";
import { formatAge } from "@/lib/patients/age.js";
import { ADMISSION_STATUS_LABELS, CHARGE_TYPE_LABELS } from "@/lib/inpatient/constants.js";
import PrintBar from "@/components/PrintBar.jsx";

export const metadata = { title: "ডিসচার্জ সামারি ও চূড়ান্ত বিল" };

export default async function DischargePrintPage({ params }) {
  const { clinic, clinicId } = await requireClinicPage({ permission: "inpatient.view" });
  const { id } = await params;
  await connectDB();

  let detail;
  try {
    detail = await getAdmissionDetail(clinicId, id);
  } catch {
    notFound();
  }
  const tpl = await getDischargeTemplate(clinicId);
  const c = tpl.config;
  const { admission: adm, stays, billPreview } = detail;
  const bill = adm.finalBillSummary?.total || adm.status !== "admitted" ? adm.finalBillSummary : billPreview;

  return (
    <div>
      <style>{`@page { size: ${c.paper === "A5" ? "A5" : "A4"}; margin: 12mm; }`}</style>
      <PrintBar backHref={`/dashboard/inpatient/${adm.id}`} backLabel="ভর্তির পাতায় ফিরুন" />
      <article className="mx-auto max-w-3xl bg-white p-8 text-[13px] text-black print:p-0">
        <header className="mb-4 border-b-2 border-black pb-3 text-center">
          {c.showLogo && clinic.theme?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinic.theme.logo} alt="" className="mx-auto mb-1 h-14 object-contain" />
          ) : null}
          <h1 className="text-xl font-bold">{clinic.name}</h1>
          {clinic.contact?.address ? <p className="text-xs">{clinic.contact.address}</p> : null}
          {clinic.contact?.phone ? <p className="text-xs">ফোন: {clinic.contact.phone}</p> : null}
          {c.headerNote ? <p className="text-xs">{c.headerNote}</p> : null}
          <p className="mt-2 text-base font-semibold underline">{c.title}</p>
        </header>

        <section className="mb-4 grid grid-cols-2 gap-y-1 rounded border border-gray-400 p-3 text-xs">
          <p><b>ভর্তি নং:</b> <span className="font-mono">{adm.admissionNo}</span></p>
          <p><b>অবস্থা:</b> {ADMISSION_STATUS_LABELS[adm.status] || adm.status}</p>
          <p><b>রোগী:</b> {adm.patient?.name} ({adm.patient?.patientNo})</p>
          <p><b>বয়স:</b> {formatAge(adm.patient?.age, adm.patient?.ageUnit)}</p>
          <p><b>ভর্তির তারিখ:</b> {formatDateBn(todayDhaka(new Date(adm.admittedAt)))}</p>
          <p><b>ডিসচার্জের তারিখ:</b> {adm.dischargedAt ? formatDateBn(todayDhaka(new Date(adm.dischargedAt))) : "চলমান"}</p>
          <p><b>ডাক্তার:</b> {adm.doctorName}</p>
          <p><b>চূড়ান্ত ইনভয়েস:</b> <span className="font-mono">{adm.finalInvoiceNo || "-"}</span></p>
        </section>

        <section className="mb-4 space-y-1.5 text-xs">
          {c.showProvisionalDiagnosis && adm.provisionalDiagnosis ? <p><b>প্রাথমিক রোগ নির্ণয়:</b> {adm.provisionalDiagnosis}</p> : null}
          {c.showFinalDiagnosis && adm.dischargeSummary?.finalDiagnosis ? <p><b>চূড়ান্ত রোগ নির্ণয়:</b> {adm.dischargeSummary.finalDiagnosis}</p> : null}
          {c.showTreatmentGiven && adm.dischargeSummary?.treatmentGiven ? <p><b>প্রদত্ত চিকিৎসা:</b> {adm.dischargeSummary.treatmentGiven}</p> : null}
          {c.showConditionAtDischarge && adm.dischargeSummary?.conditionAtDischarge ? <p><b>ডিসচার্জের সময় অবস্থা:</b> {adm.dischargeSummary.conditionAtDischarge}</p> : null}
          {c.showAdvice && adm.dischargeSummary?.advice ? <p><b>পরামর্শ:</b> {adm.dischargeSummary.advice}</p> : null}
          {c.showFollowUp && adm.dischargeSummary?.followUpDate ? <p><b>ফলো-আপ:</b> {adm.dischargeSummary.followUpDate}</p> : null}
          {adm.dischargeNote ? <p><b>নোট:</b> {adm.dischargeNote}</p> : null}
        </section>

        <h2 className="mb-2 border-b border-gray-400 pb-1 text-sm font-bold">চূড়ান্ত বিলের বিবরণ</h2>
        <table className="mb-4 w-full border-collapse text-xs">
          <thead>
            <tr className="border-y border-gray-500 bg-gray-100">
              <th className="px-2 py-1 text-left">বিবরণ</th>
              <th className="px-2 py-1 text-right">সংখ্যা/দিন</th>
              <th className="px-2 py-1 text-right">দর</th>
              <th className="px-2 py-1 text-right">টাকা</th>
            </tr>
          </thead>
          <tbody>
            {c.showBedBreakdown && stays.rows.map((r, i) => (
              <tr key={`b-${i}`} className="border-b border-gray-200">
                <td className="px-2 py-1">বেড ভাড়া: {r.bedLabel} ({formatDateBn(r.fromDate)} – {formatDateBn(r.toDate)})</td>
                <td className="px-2 py-1 text-right">{toBnDigits(r.days)}</td>
                <td className="px-2 py-1 text-right">{formatBDT(r.dailyCharge)}</td>
                <td className="px-2 py-1 text-right">{formatBDT(r.amount)}</td>
              </tr>
            ))}
            {c.showManualCharges && (adm.charges || []).map((ch, i) => (
              <tr key={`c-${i}`} className="border-b border-gray-200">
                <td className="px-2 py-1">{ch.name} ({CHARGE_TYPE_LABELS[ch.type] || ch.type})</td>
                <td className="px-2 py-1 text-right">{toBnDigits(ch.qty || 1)}</td>
                <td className="px-2 py-1 text-right">{formatBDT(ch.amount)}</td>
                <td className="px-2 py-1 text-right">{formatBDT(ch.amount * (ch.qty || 1))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-xs">
          <dt>সাবটোটাল</dt><dd className="text-right">{formatBDT(bill.subtotal)}</dd>
          {bill.discountAmount > 0 ? (
            <>
              <dt>ডিসকাউন্ট ({toBnDigits(bill.discountPercent)}%)</dt>
              <dd className="text-right">- {formatBDT(bill.discountAmount)}</dd>
            </>
          ) : null}
          {bill.taxAmount > 0 ? (<><dt>ভ্যাট</dt><dd className="text-right">{formatBDT(bill.taxAmount)}</dd></>) : null}
          <dt className="border-t border-black pt-1 font-bold">মোট বিল</dt>
          <dd className="border-t border-black pt-1 text-right font-bold">{formatBDT(bill.total)}</dd>
          {c.showAdvances ? (<><dt>মোট অগ্রিম জমা</dt><dd className="text-right">{formatBDT(bill.advancesTotal)}</dd></>) : null}
          {bill.refundDue > 0 ? (
            <><dt className="font-bold">রোগীকে ফেরত প্রাপ্য</dt><dd className="text-right font-bold">{formatBDT(bill.refundDue)}</dd></>
          ) : (
            <><dt className="font-bold">বাকি</dt><dd className="text-right font-bold">{formatBDT(bill.due)}</dd></>
          )}
        </dl>

        <div className="mt-12 flex justify-between text-xs">
          <span className="border-t border-black pt-1">{c.receiverSignatureLabel}</span>
          <span className="border-t border-black pt-1">{c.doctorSignatureLabel}</span>
        </div>
        {c.footerNote ? <footer className="mt-6 border-t border-gray-300 pt-2 text-center text-[11px] text-gray-600">{c.footerNote}</footer> : null}
      </article>
    </div>
  );
}
