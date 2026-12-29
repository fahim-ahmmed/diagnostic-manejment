import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Doctor from "@/lib/models/Doctor.js";
import { hasModules } from "@/lib/inpatient/route.js";
import { getInpatientSettings, listAdmissions } from "@/lib/inpatient/service.js";
import DeliveryForm from "@/components/inpatient/DeliveryForm.jsx";

export const metadata = { title: "নতুন ডেলিভারি রেকর্ড" };

export default async function NewDeliveryPage() {
  const { clinic, clinicId } = await requireClinicPage({ permission: "delivery.write" });
  if (!hasModules(clinic, ["inpatient", "delivery"])) notFound();
  await connectDB();

  const [admRes, doctors, settings] = await Promise.all([
    listAdmissions(clinicId, { status: "admitted", limit: 100 }),
    scoped(Doctor, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    getInpatientSettings(clinicId),
  ]);

  const docList = doctors.map((d) => ({ id: String(d._id), name: d.name }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">নতুন ডেলিভারি রেকর্ড</h1>
        <Link href="/dashboard/delivery" className="text-sm text-primary hover:underline">← ডেলিভারি তালিকা</Link>
      </div>
      <DeliveryForm
        admissions={JSON.parse(JSON.stringify(admRes.admissions))}
        doctors={docList}
        deliveryPackages={JSON.parse(JSON.stringify(settings.deliveryPackages))}
      />
    </div>
  );
}
