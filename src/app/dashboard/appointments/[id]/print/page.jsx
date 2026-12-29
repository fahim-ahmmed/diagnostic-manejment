import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Appointment from "@/lib/models/Appointment.js";
import Doctor from "@/lib/models/Doctor.js";
import Clinic from "@/lib/models/Clinic.js";
import PrintBar from "@/components/PrintBar.jsx";
import { hasPermission } from "@/lib/permissions.js";
import { getActiveTemplate } from "@/lib/templates/service.js";
import "@/lib/opd/slip-template.js"; // ডিফল্ট টেমপ্লেট নিবন্ধন
import { formatDateBn } from "@/lib/opd/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";

export const metadata = { title: "সিরিয়াল স্লিপ" };

const PAGE_SIZE = {
  A4: "A4",
  A5: "A5",
  thermal80: "80mm auto",
  thermal58: "58mm auto",
};

export default async function SlipPage({ params, searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "opd.view" });
  const { id } = await params;
  const sp = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();

  const appt = await scoped(Appointment, clinicId).findById(id).lean();
  if (!appt) notFound();

  const [doctor, clinicDoc, tpl] = await Promise.all([
    scoped(Doctor, clinicId).findById(appt.doctorId).select("name degrees specialty").lean(),
    Clinic.findById(clinicId).lean(), // লোগো সহ তাজা তথ্য
    getActiveTemplate(clinicId, "appointmentSlip"),
  ]);
  const c = tpl.config;
  const theme = clinicDoc?.theme || {};
  const contact = clinicDoc?.contact || {};
  const size = clinicDoc?.settings?.printSize || "A5";
  const narrow = size === "thermal80" || size === "thermal58";

  return (
    <div>
      <style>{`@page { size: ${PAGE_SIZE[size] || "A5"}; margin: ${narrow ? "3mm" : "10mm"}; }`}</style>

      <PrintBar
        auto={sp?.auto === "1"}
        backHref="/dashboard/appointments"
        backLabel="সিরিয়াল তালিকায় ফিরুন"
        extra={
          hasPermission(role, "opd.book") ? (
            <Link href="/dashboard/appointments/new" className="text-sm text-primary hover:underline">আরেকটা সিরিয়াল</Link>
          ) : null
        }
      />

      <article
        className="mx-auto bg-white p-6 text-sm text-black shadow-sm print:p-0 print:shadow-none"
        style={{ maxWidth: size === "thermal58" ? "58mm" : size === "thermal80" ? "80mm" : "148mm" }}
      >
        <header className="mb-3 border-b border-dashed border-black pb-3 text-center">
          {c.showLogo && theme.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={theme.logo} alt="" className="mx-auto mb-2 h-14 object-contain" />
          ) : null}
          <p className="text-lg font-bold" style={{ color: theme.primaryColor }}>{clinicDoc?.name}</p>
          {theme.headerText ? <p className="text-xs">{theme.headerText}</p> : null}
          {contact.address ? <p className="text-xs">{contact.address}</p> : null}
          {contact.phone ? <p className="text-xs">ফোন: {contact.phone}</p> : null}
        </header>

        <p className="mb-3 text-center text-base font-semibold">{c.title}</p>

        <div className="mb-3 rounded border border-black py-3 text-center">
          <p className="text-xs">সিরিয়াল নম্বর</p>
          <p className="text-5xl font-bold leading-none">{toBnDigits(appt.serialNo)}</p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt>তারিখ:</dt><dd>{formatDateBn(appt.date)}</dd>
          <dt>সময়:</dt><dd>{toBnDigits(appt.slotStart)} – {toBnDigits(appt.slotEnd)}</dd>
          <dt>ডাক্তার:</dt>
          <dd>
            {appt.doctorName}
            {c.showDoctorDegrees && doctor?.degrees ? <span className="block text-xs">{doctor.degrees}</span> : null}
          </dd>
          <dt>রোগী:</dt><dd>{appt.patientName}</dd>
          {c.showPatientNo ? (<><dt>রোগী নং:</dt><dd className="font-mono">{appt.patientNo}</dd></>) : null}
          {c.showPhone && appt.patientPhone ? (<><dt>মোবাইল:</dt><dd>{appt.patientPhone}</dd></>) : null}
          {c.showFee ? (<><dt>ভিজিট ফি:</dt><dd>{formatBDT(appt.fee)}</dd></>) : null}
        </dl>

        {appt.status === "cancelled" ? (
          <p className="mt-3 text-center font-bold text-red-700">এই সিরিয়াল বাতিল</p>
        ) : null}

        <footer className="mt-4 border-t border-dashed border-black pt-2 text-center text-xs">
          {c.footerNote ? <p>{c.footerNote}</p> : null}
          {theme.footerText ? <p>{theme.footerText}</p> : null}
        </footer>
      </article>
    </div>
  );
}

