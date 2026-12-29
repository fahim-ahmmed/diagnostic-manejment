import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Patient from "@/lib/models/Patient.js";
import Appointment from "@/lib/models/Appointment.js";
import PatientForm from "@/components/PatientForm.jsx";
import { formatAge, GENDER_LABELS } from "@/lib/patients/age.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { STATUS_LABELS_BN } from "@/lib/opd/status.js";
import { toBnDigits, formatBDT } from "@/lib/money.js";

export const metadata = { title: "রোগীর তথ্য" };

export default async function PatientPage({ params }) {
  const { clinicId, role, clinic } = await requireClinicPage({ permission: "patients.view" });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();

  const doc = await scoped(Patient, clinicId).findById(id).lean();
  if (!doc) notFound();
  const patient = JSON.parse(JSON.stringify(serializeDoc(doc)));

  const canManage = hasPermission(role, "patients.manage");
  const opdOn = clinic.modules.opd && hasPermission(role, "opd.view");
  const canBook = clinic.modules.opd && hasPermission(role, "opd.book");
  const history = opdOn
    ? await scoped(Appointment, clinicId).find({ patientId: id }).sort({ date: -1, serialNo: -1 }).limit(20).lean()
    : [];

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{patient.name}</h1>
          <p className="mt-1 text-sm text-default-600">
            <span className="font-mono">{patient.patientNo}</span> · {formatAge(patient.age, patient.ageUnit)} · {GENDER_LABELS[patient.gender]}
            {patient.phone ? ` · ${patient.phone}` : ""}
          </p>
        </div>
        {canBook ? (
          <Link href={`/dashboard/appointments/new?patientId=${patient.id}`} className="rounded-medium bg-primary px-4 py-2 text-sm text-white">
            সিরিয়াল নিন
          </Link>
        ) : null}
      </section>

      {opdOn ? (
        <section className="rounded-medium border border-default-200 bg-white">
          <h2 className="border-b border-default-200 px-5 py-3 text-base font-semibold">সিরিয়ালের ইতিহাস</h2>
          {history.length === 0 ? (
            <p className="p-5 text-sm text-default-500">এখনো কোনো সিরিয়াল নেই।</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-default-100 text-default-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">তারিখ</th>
                    <th className="px-4 py-2 font-medium">ডাক্তার</th>
                    <th className="px-4 py-2 font-medium">সিরিয়াল</th>
                    <th className="px-4 py-2 font-medium">ফি</th>
                    <th className="px-4 py-2 font-medium">অবস্থা</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {history.map((a) => (
                    <tr key={String(a._id)} className="border-b border-default-100 last:border-0">
                      <td className="px-4 py-2">{formatDateBn(a.date)}</td>
                      <td className="px-4 py-2">{a.doctorName}</td>
                      <td className="px-4 py-2">{toBnDigits(a.serialNo)}</td>
                      <td className="px-4 py-2">{formatBDT(a.fee)}</td>
                      <td className="px-4 py-2">{STATUS_LABELS_BN[a.status]}</td>
                      <td className="px-4 py-2 text-right">
                        <Link href={`/dashboard/appointments/${String(a._id)}/print`} className="text-primary hover:underline">স্লিপ</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {canManage ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">তথ্য সম্পাদনা</h2>
          <PatientForm patient={patient} />
        </section>
      ) : null}
    </div>
  );
}
