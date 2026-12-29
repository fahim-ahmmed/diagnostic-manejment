import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import PatientForm from "@/components/PatientForm.jsx";

export const metadata = { title: "নতুন রোগী" };

export default async function NewPatientPage() {
  await requireClinicPage({ permission: "patients.manage" });
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">নতুন রোগী</h1>
      <PatientForm />
    </div>
  );
}
