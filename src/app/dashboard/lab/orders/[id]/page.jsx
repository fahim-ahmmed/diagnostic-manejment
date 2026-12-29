import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import ResultEntryForm from "@/components/lab/ResultEntryForm.jsx";
import { orderView, getParametersForTest, getReportVersion } from "@/lib/lab/service.js";
import { loadInvoiceDue } from "@/lib/lab/invoice-access.js";
import { getLabSettings } from "@/lib/lab/settings.js";
import { formatAge, GENDER_LABELS } from "@/lib/patients/age.js";

export const metadata = { title: "ল্যাব অর্ডার" };

export default async function LabOrderPage({ params }) {
  const { clinicId, role, user } = await requireClinicPage({ permission: "lab.view" });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();

  const doc = await scoped(LabOrder, clinicId).findById(id).lean();
  if (!doc) notFound();

  const [params_, latestVersion, invoice, settings] = await Promise.all([
    getParametersForTest(clinicId, doc.testId),
    getReportVersion(clinicId, doc._id),
    loadInvoiceDue(clinicId, doc.invoiceId),
    getLabSettings(clinicId),
  ]);
  const data = JSON.parse(JSON.stringify({ order: orderView(doc), ...params_, latestVersion, invoice, settings }));
  const o = data.order;

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h1 className="text-2xl font-semibold">{o.testName} <span className="font-mono text-base text-default-500">{o.testCode}</span></h1>
        <p className="mt-1 text-sm text-default-600">
          {o.patient?.name} · <span className="font-mono">{o.patient?.patientNo}</span> · {formatAge(o.patient?.age, o.patient?.ageUnit)} · {GENDER_LABELS[o.patient?.gender] || "-"}
        </p>
        <p className="text-xs text-default-500">
          নমুনা নং <span className="font-mono">{o.sampleBarcode}</span>{o.invoiceNo ? <> · ইনভয়েস <span className="font-mono">{o.invoiceNo}</span></> : o.manual ? " · হাতে অর্ডার" : ""}
        </p>
      </section>

      <ResultEntryForm
        order={o}
        parameters={data.parameters}
        hasTemplate={data.hasTemplate}
        templateNote={data.templateNote}
        latestVersion={data.latestVersion}
        invoice={data.invoice}
        settings={data.settings}
        userId={user.id}
        perms={{
          entry: hasPermission(role, "lab.entry"),
          approve: hasPermission(role, "lab.approve"),
          print: hasPermission(role, "lab.print"),
          templateEdit: hasPermission(role, "lab.approve"),
        }}
      />
    </div>
  );
}
