import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Invoice from "@/lib/models/Invoice.js";
import DueCollectionBoard from "@/components/billing/DueCollectionBoard.jsx";

export const metadata = { title: "ডিউ কালেকশন" };

export default async function DueCollectionPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "billing.view" });
  const sp = await searchParams;
  await connectDB();

  const docs = await scoped(Invoice, clinicId)
    .find({ status: "active", due: { $gt: 0 } })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const initialInvoices = docs.map((d) => ({
    id: String(d._id),
    invoiceNo: d.invoiceNo || "",
    date: d.date || "",
    patientName: d.patient?.name || "—",
    patientPhone: d.patient?.phone || "",
    testNames: (d.items || []).map((it) => it.name).filter(Boolean),
    total: Number(d.total) || 0,
    paid: Number(d.paid) || 0,
    due: Number(d.due) || 0,
  }));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">💳 ডিউ কালেকশন সেন্টার</h1>
          <p className="text-xs text-slate-500">
            বিলিংয়ে যেসব রোগী বাকি রেখেছে তারা অটো এখানে থাকবে — ইনভয়েস নম্বর দিয়ে বের করে বাদবাকি পেইড করে নিন।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/billing/new"
            className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-800"
          >
            ⚡ নতুন বিল (POS)
          </Link>
          <Link
            href="/dashboard/billing"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            📋 মোট বিল ও টেস্ট
          </Link>
        </div>
      </div>

      <DueCollectionBoard
        initialInvoices={initialInvoices}
        initialQuery={(sp?.q || "").trim()}
        canPay={hasPermission(role, "billing.pay")}
        canPrint={hasPermission(role, "billing.print")}
      />
    </div>
  );
}
