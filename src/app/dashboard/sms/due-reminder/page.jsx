import Link from "next/link";
import mongoose from "mongoose";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { InvoiceView } from "@/lib/analytics/sources.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { getBalance } from "@/lib/sms/credits.js";
import { loadSmsSettings } from "@/lib/sms/settings-service.js";
import DueReminderButton from "@/components/sms/DueReminderButton.jsx";

export const metadata = { title: "বাকির রিমাইন্ডার" };

// বিলিং তালিকা থেকে লিংক: /dashboard/sms/due-reminder?invoiceId=<id> (একটা ইনভয়েস) অথবা কোনো প্যারামিটার ছাড়া (সব বাকি)
export default async function DueReminderPage({ searchParams }) {
  const { clinicId } = await requireClinicPage({ permission: "sms.manage" });
  const sp = await searchParams;
  const invoiceId = mongoose.isValidObjectId(sp?.invoiceId) ? sp.invoiceId : "";

  await connectDB();
  const invoices = scoped(InvoiceView, clinicId);
  const filter = { status: { $ne: "cancelled" }, due: { $gt: 0 } };
  if (invoiceId) filter._id = invoiceId;
  const [rows, balance, settings] = await Promise.all([
    invoices.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
    getBalance(clinicId),
    loadSmsSettings(clinicId),
  ]);
  const templateOn = settings.templates.due_reminder.enabled;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">বাকির রিমাইন্ডার SMS</h1>
        <Link href="/dashboard/sms" className="text-sm text-primary hover:underline">← SMS লগ</Link>
      </div>

      <p className="text-sm text-default-500">
        বাকি ক্রেডিট: {toBnDigits(balance)}। প্রতিটা SMS পাঠানো ম্যানুয়াল, নিজে থেকে কিছু যায় না।
        {!templateOn ? <span className="text-warning-700"> এই টেমপ্লেট সেটিংসে বন্ধ আছে।</span> : null}
      </p>

      {rows.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">
          {invoiceId ? "এই ইনভয়েসে বাকি নেই বা ইনভয়েস পাওয়া যায়নি।" : "কোনো ইনভয়েসে বাকি নেই।"}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>
                <th className="px-4 py-3 font-medium">ইনভয়েস</th>
                <th className="px-4 py-3 font-medium">রোগী</th>
                <th className="px-4 py-3 font-medium">ফোন</th>
                <th className="px-4 py-3 font-medium">বাকি</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((inv) => (
                <tr key={String(inv._id)} className="border-b border-default-100 last:border-0">
                  <td className="px-4 py-3 font-mono text-xs">{inv.invoiceNo}</td>
                  <td className="px-4 py-3">{inv.patient?.name || "-"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{inv.patient?.phone || <span className="text-danger-600">নেই</span>}</td>
                  <td className="px-4 py-3">{formatBDT(inv.due)}</td>
                  <td className="px-4 py-3 text-right">
                    <DueReminderButton invoiceId={String(inv._id)} disabled={!inv.patient?.phone || !templateOn || balance <= 0} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
