import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Doctor from "@/lib/models/Doctor.js";
import { listBeds } from "@/lib/inpatient/service.js";
import AdmissionForm from "@/components/inpatient/AdmissionForm.jsx";

export const metadata = { title: "নতুন কেবিন / বেড বুকিং" };

export default async function NewAdmissionPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "inpatient.write" });
  const sp = await searchParams;
  const initialBedId = sp?.bedId || "";

  await connectDB();
  const [doctors, availableBeds] = await Promise.all([
    scoped(Doctor, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    listBeds(clinicId, { status: "available", active: true }),
  ]);

  const docList = doctors.map((d) => ({ id: String(d._id), name: d.name, specialty: d.specialty || "" }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">নতুন কেবিন / বেড বুকিং</h1>
          <p className="text-sm text-slate-500">ফাঁকা কেবিন বা বেড নির্বাচন করে দিন, অগ্রিম ও বাকি (Due) হিসাবসহ বুক করুন।</p>
        </div>
        <Link href="/dashboard/inpatient" className="text-sm font-semibold text-teal-700 hover:underline">
          ← বেড বোর্ডে ফিরুন
        </Link>
      </div>
      <AdmissionForm
        doctors={docList}
        availableBeds={JSON.parse(JSON.stringify(availableBeds))}
        initialBedId={initialBedId}
      />
    </div>
  );
}
