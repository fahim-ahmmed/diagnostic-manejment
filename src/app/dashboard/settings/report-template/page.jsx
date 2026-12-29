import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { getActiveTemplate, listTemplateVersions } from "@/lib/templates/service.js";
import ReportTemplateForm from "@/components/lab/ReportTemplateForm.jsx";
import "@/lib/lab/report-template.js";

export const metadata = { title: "রিপোর্ট টেমপ্লেট" };

export default async function ReportTemplatePage() {
  const { clinicId, clinic } = await requireClinicPage({ permission: "settings.manage" });
  if (!clinic.modules.lab) notFound();
  await connectDB();
  const [tpl, versions, doc] = await Promise.all([
    getActiveTemplate(clinicId, "labReport"),
    listTemplateVersions(clinicId, "labReport"),
    Clinic.findById(clinicId).lean(),
  ]);
  const data = JSON.parse(
    JSON.stringify({
      initial: tpl.config,
      versions,
      clinic: { name: doc.name, theme: doc.theme, contact: doc.contact },
    })
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">ল্যাব রিপোর্ট টেমপ্লেট</h1>
        <p className="mt-1 text-sm text-default-500">লোগো, হেডার-ফুটার, কী কী দেখাবে ও স্বাক্ষরকারী ঠিক করুন। প্রতিবার সেভে নতুন সংস্করণ হয়।</p>
      </div>
      <ReportTemplateForm initial={data.initial} clinic={data.clinic} versions={data.versions} />
    </div>
  );
}
