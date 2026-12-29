import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import Clinic from "@/lib/models/Clinic.js";
import PrintBar from "@/components/PrintBar.jsx";
import LabReportView from "@/components/lab/LabReportView.jsx";
import { getReportVersion } from "@/lib/lab/service.js";
import { getActiveTemplate } from "@/lib/templates/service.js";
import { LAB_STATUS_LABELS } from "@/lib/lab/status.js";
import "@/lib/lab/report-template.js";

export const metadata = { title: "ল্যাব রিপোর্ট (ইনভয়েস)" };

// একটা ইনভয়েসের সব অনুমোদিত টেস্ট এক রিপোর্টে
export default async function InvoiceReportPage({ params, searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "lab.view" });
  const { invoiceId } = await params;
  const sp = await searchParams;
  if (!mongoose.isValidObjectId(invoiceId)) notFound();
  await connectDB();

  const orders = await scoped(LabOrder, clinicId).find({ invoiceId }).sort({ testName: 1 }).lean();
  if (!orders.length) notFound();

  const approved = orders.filter((o) => o.currentVersion > 0);
  const pending = orders.filter((o) => !(o.currentVersion > 0));
  const versions = await Promise.all(approved.map((o) => getReportVersion(clinicId, o._id)));
  const [clinicDoc, tpl] = await Promise.all([Clinic.findById(clinicId).lean(), getActiveTemplate(clinicId, "labReport")]);

  const items = versions.filter(Boolean).map((v, i) => ({
    testCode: v.snapshot?.testCode,
    testName: v.snapshot?.testName,
    patient: v.snapshot?.patient,
    invoiceNo: v.snapshot?.invoiceNo,
    sampleBarcode: v.snapshot?.sampleBarcode,
    sampleCollectedAt: v.snapshot?.sampleCollectedAt,
    results: v.results,
    note: v.note,
    version: v.version,
    verifyCode: v.verifyCode,
    approvedByName: v.approvedByName,
    approvedAt: v.approvedAt,
    reason: v.reason,
    correctionOpen: approved[i].status === "result_entered" && !!approved[i].reopenReason,
  }));
  const clinic = JSON.parse(JSON.stringify({ name: clinicDoc.name, theme: clinicDoc.theme, contact: clinicDoc.contact }));

  return (
    <div>
      <style>{`@page { size: ${tpl.config.paper === "A5" ? "A5" : "A4"}; margin: 12mm; }`}</style>
      <PrintBar auto={sp?.auto === "1"} backHref="/dashboard/lab" backLabel="ওয়ার্কলিস্টে ফিরুন" />
      {pending.length ? (
        <p className="no-print mb-4 rounded-medium bg-warning-50 p-3 text-sm text-warning-800">
          এখনো অনুমোদিত হয়নি: {pending.map((o) => `${o.testName} (${LAB_STATUS_LABELS[o.status]})`).join(", ")}। এগুলো এই রিপোর্টে নেই।
        </p>
      ) : null}
      {items.length ? (
        <LabReportView config={tpl.config} clinic={clinic} items={JSON.parse(JSON.stringify(items))} />
      ) : (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-600">এই ইনভয়েসের কোনো টেস্ট এখনো অনুমোদিত হয়নি।</p>
      )}
    </div>
  );
}
