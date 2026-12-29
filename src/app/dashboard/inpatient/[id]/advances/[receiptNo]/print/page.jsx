import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { getAdmissionDetail } from "@/lib/inpatient/service.js";
import { formatBDT } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { PAYMENT_METHOD_LABELS } from "@/lib/inpatient/constants.js";
import PrintBar from "@/components/PrintBar.jsx";

export const metadata = { title: "অগ্রিম জমার রসিদ" };

export default async function AdvanceReceiptPrintPage({ params }) {
  const { clinic, clinicId } = await requireClinicPage({ permission: "inpatient.view" });
  const { id, receiptNo } = await params;
  await connectDB();

  let detail;
  try {
    detail = await getAdmissionDetail(clinicId, id);
  } catch {
    notFound();
  }
  const adm = detail.admission;
  const adv = (adm.advances || []).find((a) => a.receiptNo === decodeURIComponent(receiptNo));
  if (!adv) notFound();

  return (
    <div>
      <style>{`@page { size: A5; margin: 10mm; }`}</style>
      <PrintBar backHref={`/dashboard/inpatient/${adm.id}`} backLabel="ভর্তির পাতায় ফিরুন" />
      <article className="mx-auto max-w-lg rounded-medium border border-default-300 bg-white p-6 text-sm text-black print:border-0 print:p-0">
        <header className="mb-4 border-b border-black pb-3 text-center">
          <h1 className="text-lg font-bold">{clinic.name}</h1>
          {clinic.contact?.address ? <p className="text-xs">{clinic.contact.address}</p> : null}
          {clinic.contact?.phone ? <p className="text-xs">ফোন: {clinic.contact.phone}</p> : null}
          <p className="mt-2 font-semibold underline">ভর্তি অগ্রিম জমার রসিদ</p>
        </header>
        <dl className="grid grid-cols-2 gap-y-2 text-xs">
          <dt className="text-default-600">রসিদ নং:</dt><dd className="font-mono font-semibold">{adv.receiptNo}</dd>
          <dt className="text-default-600">তারিখ:</dt><dd>{formatDateBn(adv.date)}</dd>
          <dt className="text-default-600">ভর্তি নং:</dt><dd className="font-mono">{adm.admissionNo}</dd>
          <dt className="text-default-600">রোগী:</dt><dd className="font-semibold">{adm.patient?.name} ({adm.patient?.patientNo})</dd>
          <dt className="text-default-600">বেড:</dt><dd>{adm.bedLabel}</dd>
          <dt className="text-default-600">মাধ্যম:</dt><dd>{PAYMENT_METHOD_LABELS[adv.method] || adv.method}{adv.txnRef ? ` (${adv.txnRef})` : ""}</dd>
          <dt className="text-default-600">জমার পরিমাণ:</dt><dd className="text-base font-bold">{formatBDT(adv.amount)}</dd>
          <dt className="text-default-600">গ্রহণকারী:</dt><dd>{adv.byName || "-"}</dd>
        </dl>
        {adv.note ? <p className="mt-3 text-xs">নোট: {adv.note}</p> : null}
        <div className="mt-10 flex justify-between text-xs">
          <span className="border-t border-black pt-1">রোগী / অভিভাবক</span>
          <span className="border-t border-black pt-1">ক্যাশিয়ার / রিসেপশন</span>
        </div>
      </article>
    </div>
  );
}
