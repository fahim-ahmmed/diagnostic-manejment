import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { listTemplateVersions } from "@/lib/templates/service.js";
import { getInvoiceTemplate } from "@/lib/billing/settings.js";
import TemplateEditor from "@/components/billing/TemplateEditor.jsx";

export const metadata = { title: "ইনভয়েস টেমপ্লেট" };

export default async function InvoiceTemplatePage() {
  // settings.manage এর নিজের মডিউল নেই; billing বন্ধ থাকলে 404
  const { clinicId, clinic } = await requireClinicPage({ permission: "settings.manage" });
  if (clinic.modules?.billing !== true) notFound();
  await connectDB();
  const [active, versions, c] = await Promise.all([
    getInvoiceTemplate(clinicId),
    listTemplateVersions(clinicId, "invoice", 50),
    Clinic.findById(clinicId).lean(),
  ]);
  const data = JSON.parse(
    JSON.stringify({
      initial: active.config,
      versions,
      activeVersion: active.version,
      clinic: { name: c?.name, contact: c?.contact || {}, theme: c?.theme || {}, settings: c?.settings || {} },
    })
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ইনভয়েস টেমপ্লেট</h1>
        <Link href="/dashboard/settings" className="text-sm text-primary hover:underline">সেটিংসে ফিরুন</Link>
      </div>
      <TemplateEditor initial={data.initial} versions={data.versions} activeVersion={data.activeVersion} clinic={data.clinic} />
    </div>
  );
}
