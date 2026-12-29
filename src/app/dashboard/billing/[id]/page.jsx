import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { hasPermission } from "@/lib/permissions.js";
import { getInvoiceDetail } from "@/lib/billing/queries.js";
import { summarizePayments } from "@/lib/billing/calc.js";
import { INVOICE_STATUS_LABELS, ITEM_TYPE_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/billing/constants.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import { formatAge } from "@/lib/patients/age.js";
import { dhakaTimeBn } from "@/lib/billing/print-model.js";
import InvoiceActions from "@/components/billing/InvoiceActions.jsx";

export const metadata = { title: "ইনভয়েস" };

const ADJ_LABELS = { refund: "রিফান্ড", cancel: "বাতিল", correction: "সংশোধন" };

export default async function InvoiceDetailPage({ params }) {
  const { clinic, clinicId, role } = await requireClinicPage({ permission: "billing.view" });
  const { id } = await params;
  await connectDB();
  let detail;
  try {
    detail = await getInvoiceDetail(clinicId, id);
  } catch {
    notFound();
  }
  const data = JSON.parse(JSON.stringify(detail));
  const { invoice: inv, payments, adjustments, printLogs } = data;
  const sums = summarizePayments(payments);
  const drift = sums.paid !== inv.paid && inv.status === "active";
  const canPrint = hasPermission(role, "billing.print") && (inv.printCount === 0 || hasPermission(role, "billing.reprint"));
  const hasTests = (inv.items || []).some((it) => (it.tests || []).length > 0);
  const canLabReport = clinic?.modules?.lab === true && hasPermission(role, "lab.view") && inv.status === "active" && hasTests;
  const canDueSms = clinic?.modules?.sms === true && hasPermission(role, "sms.manage") && inv.status === "active" && inv.due > 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">ইনভয়েস <span className="font-mono text-xl">{inv.invoiceNo}</span></h1>
          <p className="text-sm text-default-500">
            {formatDateBn(inv.date)} {dhakaTimeBn(inv.createdAt)} · {inv.createdByName} ·{" "}
            <span className={inv.status === "cancelled" ? "font-medium text-danger" : ""}>{INVOICE_STATUS_LABELS[inv.status]}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {canPrint ? (
            <Link href={`/dashboard/billing/${inv.id}/print`} className="rounded-medium bg-primary px-3 py-2 text-white">
              {inv.printCount > 0 ? "পুনরায় প্রিন্ট (ডুপ্লিকেট)" : "প্রিন্ট"}
            </Link>
          ) : null}
          {canLabReport ? (
            <Link href={`/dashboard/lab/invoice/${inv.id}/report`} className="rounded-medium border border-default-300 px-3 py-2 hover:border-primary">
              ল্যাব রিপোর্ট
            </Link>
          ) : null}
          {canDueSms ? (
            <Link href={`/dashboard/sms/due-reminder?invoiceId=${inv.id}`} className="rounded-medium border border-warning-400 px-3 py-2 text-warning-700 hover:bg-warning-50">
              বাকি রিমাইন্ডার SMS
            </Link>
          ) : null}
          <Link href="/dashboard/billing" className="rounded-medium border border-default-300 px-3 py-2 hover:border-primary">তালিকা</Link>
        </div>
      </div>

      {inv.status === "cancelled" ? (
        <p className="rounded-medium bg-danger-50 p-3 text-sm text-danger-700">
          বাতিল: {inv.cancelReason} ({inv.cancelledByName})
        </p>
      ) : null}
      {drift ? (
        <p role="alert" className="rounded-medium bg-warning-50 p-3 text-sm text-warning-800">
          সতর্কতা: জমার হিসাব মিলছে না (ইনভয়েসে {formatBDT(inv.paid)}, লেনদেন অনুযায়ী {formatBDT(sums.paid)})। যেকোনো পেমেন্ট/রিফান্ড করলে নিজে ঠিক হবে; না হলে অ্যাডমিনকে জানান।
        </p>
      ) : null}

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 text-sm md:grid-cols-2">
        <div>
          <p className="font-medium">{inv.patient?.name} <span className="font-mono text-xs text-default-500">{inv.patient?.patientNo}</span></p>
          <p className="text-default-500">{formatAge(inv.patient?.age, inv.patient?.ageUnit)}{inv.patient?.phone ? ` · ${inv.patient.phone}` : ""}</p>
        </div>
        <div className="text-default-600">
          {inv.referrer ? <p>রেফারার: {inv.referrer.name}</p> : null}
          {inv.appointmentId ? <p>সিরিয়ালের সাথে যুক্ত</p> : null}
          {inv.note ? <p>নোট: {inv.note}</p> : null}
        </div>
      </section>

      <section className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>
              <th className="px-4 py-3 font-medium">বিবরণ</th>
              <th className="px-4 py-3 text-right font-medium">সংখ্যা</th>
              <th className="px-4 py-3 text-right font-medium">দর</th>
              <th className="px-4 py-3 text-right font-medium">টাকা</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((it, i) => (
              <tr key={i} className="border-b border-default-100 last:border-0">
                <td className="px-4 py-3">
                  {it.name}{it.doctorName ? ` (${it.doctorName})` : ""} <span className="text-xs text-default-400">{ITEM_TYPE_LABELS[it.type]}</span>
                  {it.type === "package" && it.tests.length ? <span className="block text-xs text-default-500">{it.tests.map((t) => t.name).join(", ")}</span> : null}
                </td>
                <td className="px-4 py-3 text-right">{toBnDigits(it.qty)}</td>
                <td className="px-4 py-3 text-right">{formatBDT(it.unitPrice)}</td>
                <td className="px-4 py-3 text-right">{formatBDT(it.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-default-200 p-4 text-sm">
          <dt>সাবটোটাল</dt><dd className="text-right">{formatBDT(inv.subtotal)}</dd>
          {inv.discount.amount > 0 ? (
            <>
              <dt>ডিসকাউন্ট ({toBnDigits(inv.discount.percent)}%)</dt><dd className="text-right">- {formatBDT(inv.discount.amount)}</dd>
              <dt className="text-xs text-default-500">ডিসকাউন্ট দিয়েছেন</dt>
              <dd className="text-right text-xs text-default-600">{inv.discount.doctorName || "—"}</dd>
              {inv.discount.approvedByName ? (<><dt className="text-xs text-default-500">অনুমোদন</dt><dd className="text-right text-xs text-default-600">{inv.discount.approvedByName}</dd></>) : null}
              {inv.discount.reason ? (<><dt className="text-xs text-default-500">কারণ</dt><dd className="text-right text-xs text-default-600">{inv.discount.reason}</dd></>) : null}
            </>
          ) : null}
          {inv.tax.amount > 0 ? (<><dt>ভ্যাট ({toBnDigits(inv.tax.percent)}%)</dt><dd className="text-right">{formatBDT(inv.tax.amount)}</dd></>) : null}
          <dt className="border-t border-default-200 pt-1 font-semibold">মোট</dt><dd className="border-t border-default-200 pt-1 text-right font-semibold">{formatBDT(inv.total)}</dd>
          <dt>জমা</dt><dd className="text-right">{formatBDT(inv.paid)}</dd>
          <dt className="font-medium">বাকি</dt><dd className={`text-right font-medium ${inv.due > 0 ? "text-warning-700" : ""}`}>{formatBDT(inv.due)}</dd>
        </dl>
      </section>

      <InvoiceActions
        invoice={{ id: inv.id, status: inv.status, due: inv.due, paid: inv.paid }}
        canPay={hasPermission(role, "billing.pay")}
        canRefund={hasPermission(role, "billing.refund")}
        canCancel={hasPermission(role, "billing.cancel")}
      />

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <h2 className="mb-3 font-semibold">পেমেন্ট ও রিফান্ড</h2>
        {payments.length === 0 ? <p className="text-sm text-default-500">কোনো লেনদেন নেই।</p> : (
          <ul className="divide-y divide-default-100 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className={p.type === "refund" ? "font-medium text-danger" : "font-medium"}>{p.type === "refund" ? "রিফান্ড" : "জমা"}</span>{" "}
                  {PAYMENT_METHOD_LABELS[p.method]} {p.txnRef ? <span className="font-mono text-xs text-default-500">{p.txnRef}</span> : null}
                  <span className="block text-xs text-default-500">{formatDateBn(p.date)} · {p.receivedByName}{p.type === "refund" && p.note ? ` · ${p.note}` : ""}</span>
                </span>
                <span>{p.type === "refund" ? "- " : ""}{formatBDT(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        {adjustments.length ? (
          <div className="mt-4 border-t border-default-100 pt-3 text-xs text-default-500">
            {adjustments.map((a) => <p key={a.id}>{ADJ_LABELS[a.type]}{a.amount ? ` ${formatBDT(a.amount)}` : ""}: {a.reason} ({a.byName})</p>)}
          </div>
        ) : null}
      </section>

      <p className="text-xs text-default-500">
        প্রিন্ট হয়েছে {toBnDigits(inv.printCount)} বার{printLogs.length ? ` · শেষবার ${printLogs[0].userName}` : ""} · টেমপ্লেট ভার্সন {toBnDigits(inv.templateVersion)}
      </p>
    </div>
  );
}
