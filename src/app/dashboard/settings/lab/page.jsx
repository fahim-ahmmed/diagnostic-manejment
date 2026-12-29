import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { getLabSettings } from "@/lib/lab/settings.js";
import LabSettingsForm from "@/components/lab/LabSettingsForm.jsx";

export const metadata = { title: "ল্যাব নীতি" };

export default async function LabSettingsPage() {
  const { clinicId, clinic } = await requireClinicPage({ permission: "settings.manage" });
  if (!clinic.modules.lab) notFound();
  const initial = await getLabSettings(clinicId);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">ল্যাব নীতি</h1>
      <LabSettingsForm initial={initial} />
    </div>
  );
}
