import mongoose from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { hasPermission } from "@/lib/permissions.js";
import { getInvoiceDetail } from "@/lib/billing/queries.js";
import { getBillingSettings, getInvoiceTemplateVersion } from "@/lib/billing/settings.js";
import { buildInvoiceView, copiesToPrint } from "@/lib/billing/print-model.js";
import PrintShell from "@/components/billing/PrintShell.jsx";

export const metadata = { title: "ইনভয়েস প্রিন্ট" };

export default async function InvoicePrintPage({ params, searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "billing.print" });
  const { id } = await params;
  const sp = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();

  let detail;
  try {
    detail = await getInvoiceDetail(clinicId, id);
  } catch {
    notFound();
  }
  const { invoice, payments } = detail;
  const back = `/dashboard/billing/${id}`;
  const isDuplicate = invoice.printCount > 0;

  if (isDuplicate && !hasPermission(role, "billing.reprint")) {
    return (
      <div className="flex flex-col gap-3 rounded-medium border border-default-200 bg-white p-6">
        <p role="alert" className="text-danger">এই ইনভয়েস আগেই ছাপা হয়েছে। পুনরায় প্রিন্টের অনুমতি (billing.reprint) আপনার নেই।</p>
        <Link href={back} className="text-sm text-primary hover:underline">ইনভয়েসে ফিরুন</Link>
      </div>
    );
  }

  const [clinicDoc, settings, tpl] = await Promise.all([
    Clinic.findById(clinicId).lean(), // লোগো সহ তাজা তথ্য
    getBillingSettings(clinicId),
    getInvoiceTemplateVersion(clinicId, invoice.templateVersion), // ইনভয়েসে সংরক্ষিত ভার্সনেই রিপ্রিন্ট
  ]);
  const clinic = JSON.parse(
    JSON.stringify({ name: clinicDoc?.name, contact: clinicDoc?.contact || {}, theme: clinicDoc?.theme || {}, settings: clinicDoc?.settings || {} })
  );

  const copies = copiesToPrint(settings);
  const views = copies.map((copy) => buildInvoiceView({ invoice, payments, template: tpl.config, clinic, copy, isDuplicate: false }));

  return (
    <PrintShell
      invoiceId={id}
      views={JSON.parse(JSON.stringify(views))}
      layout={settings.copyLayout}
      initialDuplicate={isDuplicate}
      auto={sp?.auto === "1" && !isDuplicate}
      backHref={back}
      copies={copies}
      paper={views[0].paper}
    />
  );
}
