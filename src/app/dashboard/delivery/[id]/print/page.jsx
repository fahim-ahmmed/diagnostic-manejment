import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { hasModules } from "@/lib/inpatient/route.js";
import { getDelivery } from "@/lib/inpatient/delivery-service.js";
import { getInpatientSettings } from "@/lib/inpatient/service.js";
import { toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { BABY_OUTCOME_LABELS, DELIVERY_TYPE_LABELS } from "@/lib/inpatient/constants.js";
import PrintBar from "@/components/PrintBar.jsx";

export const metadata = { title: "জন্ম তথ্য ফর্ম প্রিন্ট" };

export default async function DeliveryPrintPage({ params }) {
  const { clinic, clinicId } = await requireClinicPage({ permission: "delivery.view" });
  if (!hasModules(clinic, ["inpatient", "delivery"])) notFound();
  const { id } = await params;
  await connectDB();

  let rec;
  try {
    rec = await getDelivery(clinicId, id);
  } catch {
    notFound();
  }
  const settings = await getInpatientSettings(clinicId);

  return (
    <div>
      <style>{`@page { size: A4; margin: 14mm; }`}</style>
      <PrintBar backHref="/dashboard/delivery" backLabel="ডেলিভারি তালিকায় ফিরুন" />
      <article className="mx-auto max-w-2xl bg-white p-8 text-sm text-black print:p-0">
        <header className="mb-6 border-b-2 border-black pb-3 text-center">
          <h1 className="text-xl font-bold">{clinic.name}</h1>
          {clinic.contact?.address ? <p className="text-xs">{clinic.contact.address}</p> : null}
          {clinic.contact?.phone ? <p className="text-xs">ফোন: {clinic.contact.phone}</p> : null}
          <p className="mt-2 text-base font-semibold underline">{settings.birthFormHeader}</p>
        </header>

        <dl className="mb-6 grid grid-cols-2 gap-y-2 text-xs">
          <dt className="font-semibold">ভর্তি নং:</dt><dd className="font-mono">{rec.admissionNo}</dd>
          <dt className="font-semibold">ডেলিভারির তারিখ:</dt><dd>{formatDateBn(rec.date)}</dd>
          <dt className="font-semibold">মায়ের নাম:</dt><dd>{rec.mother?.name}</dd>
          <dt className="font-semibold">রোগী নং:</dt><dd className="font-mono">{rec.mother?.patientNo}</dd>
          <dt className="font-semibold">অভিভাবক / স্বামী:</dt><dd>{rec.mother?.guardianName || "-"}</dd>
          <dt className="font-semibold">ঠিকানা:</dt><dd>{rec.mother?.address || "-"}</dd>
          <dt className="font-semibold">ডেলিভারির ধরন:</dt><dd>{DELIVERY_TYPE_LABELS[rec.type] || rec.type}</dd>
          <dt className="font-semibold">দায়িত্বপ্রাপ্ত ডাক্তার:</dt><dd>{rec.doctorName || "-"}</dd>
          {rec.anaesthetistName ? (<><dt className="font-semibold">অ্যানেস্থেটিস্ট:</dt><dd>{rec.anaesthetistName}</dd></>) : null}
          {rec.assistantName ? (<><dt className="font-semibold">সহকারী:</dt><dd>{rec.assistantName}</dd></>) : null}
        </dl>

        <h2 className="mb-2 border-b border-gray-400 pb-1 text-sm font-bold">নবজাতকের বিবরণ</h2>
        <table className="mb-6 w-full border-collapse text-xs">
          <thead>
            <tr className="border-y border-gray-500 bg-gray-100">
              <th className="px-2 py-1 text-left">ক্রম</th>
              <th className="px-2 py-1 text-left">লিঙ্গ</th>
              <th className="px-2 py-1 text-left">ওজন</th>
              <th className="px-2 py-1 text-left">জন্মের সময়</th>
              <th className="px-2 py-1 text-left">অবস্থা</th>
              <th className="px-2 py-1 text-left">ফলাফল</th>
            </tr>
          </thead>
          <tbody>
            {(rec.babies || []).map((b, i) => (
              <tr key={i} className="border-b border-gray-200">
                <td className="px-2 py-1">{toBnDigits(i + 1)}</td>
                <td className="px-2 py-1">{b.gender === "male" ? "ছেলে" : b.gender === "female" ? "মেয়ে" : "অন্যান্য"}</td>
                <td className="px-2 py-1">{toBnDigits(b.weightGrams)} গ্রাম</td>
                <td className="px-2 py-1">{b.birthTime || "-"}</td>
                <td className="px-2 py-1">{b.condition || "-"}</td>
                <td className="px-2 py-1">{BABY_OUTCOME_LABELS[b.outcome] || b.outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-14 flex justify-between text-xs">
          <span className="border-t border-black pt-1">অভিভাবকের স্বাক্ষর</span>
          <span className="border-t border-black pt-1">দায়িত্বপ্রাপ্ত ডাক্তার / কর্তৃপক্ষ</span>
        </div>

        <footer className="mt-8 border-t border-gray-300 pt-2 text-center text-[11px] text-gray-600">
          {settings.birthFormFooter}
        </footer>
      </article>
    </div>
  );
}
