import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import DoctorForm from "@/components/DoctorForm.jsx";

export const metadata = { title: "নতুন ডাক্তার" };

export default async function NewDoctorPage() {
  await requireClinicPage({ permission: "doctors.manage" });
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">নতুন ডাক্তার</h1>
      <DoctorForm />
    </div>
  );
}
