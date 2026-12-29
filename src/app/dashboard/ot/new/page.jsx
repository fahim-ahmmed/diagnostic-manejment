import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Doctor from "@/lib/models/Doctor.js";
import { hasModules } from "@/lib/inpatient/route.js";
import { listAdmissions } from "@/lib/inpatient/service.js";
import { todayDhaka } from "@/lib/opd/dates.js";
import OtBookingForm from "@/components/inpatient/OtBookingForm.jsx";

export const metadata = { title: "নতুন OT বুকিং" };

export default async function NewOtBookingPage({ searchParams }) {
  const { clinic, clinicId } = await requireClinicPage({ permission: "ot.manage" });
  if (!hasModules(clinic, ["inpatient", "ot"])) notFound();
  const sp = await searchParams;
  const defaultDate = sp?.date || todayDhaka();
  await connectDB();

  const [admRes, doctors] = await Promise.all([
    listAdmissions(clinicId, { status: "admitted", limit: 100 }),
    scoped(Doctor, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
  ]);

  const docList = doctors.map((d) => ({ id: String(d._id), name: d.name }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">নতুন OT বুকিং</h1>
        <Link href="/dashboard/ot" className="text-sm text-primary hover:underline">← OT শিডিউল</Link>
      </div>
      <OtBookingForm
        admissions={JSON.parse(JSON.stringify(admRes.admissions))}
        doctors={docList}
        defaultDate={defaultDate}
      />
    </div>
  );
}
