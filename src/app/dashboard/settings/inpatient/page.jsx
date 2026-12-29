import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { hasModules } from "@/lib/inpatient/route.js";
import { getDischargeTemplate, getInpatientSettings } from "@/lib/inpatient/service.js";
import InpatientSettingsForm from "@/components/inpatient/InpatientSettingsForm.jsx";

export const metadata = { title: "ভর্তি/বেড নীতি ও ডিসচার্জ টেমপ্লেট" };

export default async function InpatientSettingsPage() {
  const { clinic, clinicId } = await requireClinicPage({ permission: "settings.manage" });
  if (!hasModules(clinic, ["inpatient"])) notFound();
  await connectDB();
  const [settings, template] = await Promise.all([
    getInpatientSettings(clinicId),
    getDischargeTemplate(clinicId),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ভর্তি/বেড নীতি ও ডিসচার্জ টেমপ্লেট</h1>
        <Link href="/dashboard/settings" className="text-sm text-primary hover:underline">← সেটিংস</Link>
      </div>
      <InpatientSettingsForm
        settings={JSON.parse(JSON.stringify(settings))}
        template={JSON.parse(JSON.stringify(template))}
      />
    </div>
  );
}
