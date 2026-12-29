import mongoose from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import Invoice from "@/lib/models/Invoice.js";
import Clinic from "@/lib/models/Clinic.js";
import PrintBar from "@/components/PrintBar.jsx";
import LabReportView from "@/components/lab/LabReportView.jsx";
import { getReportVersion } from "@/lib/lab/service.js";
import { getActiveTemplate } from "@/lib/templates/service.js";
import { formatTaka } from "@/lib/money.js";
import "@/lib/lab/report-template.js";

export const metadata = { title: "ল্যাব রিপোর্ট" };

export default async function ReportPage({ params, searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "lab.view" });
  const { id } = await params;
  const sp = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();

  const order = await scoped(LabOrder, clinicId).findById(id).lean();
  if (!order) notFound();
  const wanted = Number(sp?.version) || undefined;

  const [version, clinicDoc, tpl, invoice] = await Promise.all([
    getReportVersion(clinicId, order._id, wanted),
    Clinic.findById(clinicId).lean(),
    getActiveTemplate(clinicId, "labReport"),
    order.invoiceId ? scoped(Invoice, clinicId).findById(order.invoiceId).select("invoiceNo due status").lean() : null,
  ]);

  if (!version) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">
        এই অর্ডারের কোনো অনুমোদিত রিপোর্ট নেই। ল্যাব থেকে অনুমোদনের পর রিপোর্ট দেখা যাবে।
      </div>
    );
  }

  const duePaisa = Number(invoice?.due) || 0;

  const item = {
    testCode: version.snapshot?.testCode,
    testName: version.snapshot?.testName,
    patient: version.snapshot?.patient,
    invoiceNo: version.snapshot?.invoiceNo,
    sampleBarcode: version.snapshot?.sampleBarcode,
    sampleCollectedAt: version.snapshot?.sampleCollectedAt,
    results: version.results,
    note: version.note,
    version: version.version,
    verifyCode: version.verifyCode,
    approvedByName: version.approvedByName,
    approvedAt: version.approvedAt,
    reason: version.reason,
    correctionOpen: order.status === "result_entered" && !!order.reopenReason,
  };
  const clinic = JSON.parse(JSON.stringify({ name: clinicDoc.name, theme: clinicDoc.theme, contact: clinicDoc.contact }));
  const cfg = tpl.config;

  return (
    <div className="flex flex-col gap-4">
      <style>{`@page { size: ${cfg.paper === "A5" ? "A5" : "A4"}; margin: ${clinic?.theme?.reportPadImage ? "0mm" : "10mm"}; }`}</style>
      <PrintBar
        auto={sp?.auto === "1" && duePaisa <= 0}
        backHref={`/dashboard/lab/orders/${id}`}
        backLabel="অর্ডারে ফিরুন"
        extra={
          !hasPermission(role, "lab.print") ? (
            <span className="text-sm font-medium text-amber-700">প্রিন্টের অনুমতি নেই</span>
          ) : null
        }
      />

      {/* বকেয়া (DUE) সতর্কতা ব্যানার — শুধু স্ক্রিনে দেখাবে, প্রিন্টে আসবে না */}
      {duePaisa > 0 ? (
        <div className="print:hidden mx-auto flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-300 bg-rose-50 px-5 py-3.5 text-sm text-rose-900 shadow-sm">
          <div>
            <p className="font-bold">⚠️ সতর্কতা: এই রোগীর বিলে {formatTaka(duePaisa)} বকেয়া (DUE) আছে!</p>
            <p className="text-xs text-rose-700">
              রিপোর্ট ডেলিভারি দেওয়ার আগে ফ্রন্টডেস্ক থেকে বকেয়া টাকা সংগ্রহ করে নিন।
            </p>
          </div>
          {order.invoiceId ? (
            <Link
              href={`/dashboard/billing/${order.invoiceId}`}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
            >
              বকেয়া পরিশোধ করুন →
            </Link>
          ) : null}
        </div>
      ) : null}

      <LabReportView config={cfg} clinic={clinic} items={JSON.parse(JSON.stringify([item]))} />
    </div>
  );
}
