import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import SmsLog from "@/lib/models/SmsLog.js";
import { toBnDigits } from "@/lib/money.js";
import { buildSmsLogFilter, SMS_PAGE_SIZE } from "@/lib/sms/query.js";
import { getBalance } from "@/lib/sms/credits.js";
import { TEMPLATE_KEYS } from "@/lib/sms/render.js";
import { STATUS_CLASS, STATUS_LABELS, formatDhakaDateTime, templateLabel } from "@/lib/sms/format.js";

export const metadata = { title: "SMS লগ" };

function href(params, override = {}) {
  const merged = { ...params, ...override };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v) qs.set(k, String(v));
  const s = qs.toString();
  return `/dashboard/sms${s ? `?${s}` : ""}`;
}

export default async function SmsPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "sms.view" });
  const canManage = hasPermission(role, "sms.manage");
  const sp = await searchParams;
  const params = {
    status: sp?.status || "",
    template: sp?.template || "",
    to: (sp?.to || "").trim(),
    from: sp?.from || "",
    toDate: sp?.toDate || "",
  };
  const page = Math.max(1, Number(sp?.page) || 1);
  const filter = buildSmsLogFilter(params);

  await connectDB();
  const logs = scoped(SmsLog, clinicId);
  const [rows, total, balance, failedCount] = await Promise.all([
    logs.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * SMS_PAGE_SIZE).limit(SMS_PAGE_SIZE).lean(),
    logs.countDocuments(filter),
    getBalance(clinicId),
    logs.countDocuments({ status: "failed" }),
  ]);
  const pages = Math.max(1, Math.ceil(total / SMS_PAGE_SIZE));
  const hasFilter = Object.values(params).some(Boolean);
  const field = "rounded-medium border border-default-200 bg-white px-3 py-2";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">SMS</h1>
        {canManage ? (
          <div className="flex flex-wrap gap-2 text-sm">
            <Link href="/dashboard/sms/due-reminder" className="rounded-medium border border-default-300 px-3 py-2 hover:border-primary">বাকির রিমাইন্ডার</Link>
            <Link href="/dashboard/settings/sms" className="rounded-medium border border-default-300 px-3 py-2 hover:border-primary">সেটিংস ও টেমপ্লেট</Link>
          </div>
        ) : null}
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-medium border border-default-200 bg-white p-4">
          <p className="text-xs text-default-500">বাকি SMS ক্রেডিট</p>
          <p className={`text-2xl font-semibold ${balance <= 0 ? "text-danger-600" : ""}`}>{toBnDigits(balance)}</p>
          {balance <= 0 ? <p className="mt-1 text-xs text-danger-600">ক্রেডিট শেষ, SMS যাচ্ছে না। রিচার্জ করতে সিস্টেম প্রদানকারীকে জানান।</p> : null}
        </div>
        <div className="rounded-medium border border-default-200 bg-white p-4">
          <p className="text-xs text-default-500">মোট লগ (এই ফিল্টারে)</p>
          <p className="text-2xl font-semibold">{toBnDigits(total)}</p>
        </div>
        <Link href={href({}, { status: "failed" })} className="rounded-medium border border-default-200 bg-white p-4 hover:border-primary">
          <p className="text-xs text-default-500">মোট ব্যর্থ</p>
          <p className="text-2xl font-semibold">{toBnDigits(failedCount)}</p>
        </Link>
      </section>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">নম্বর</span>
          <input name="to" defaultValue={params.to} placeholder="০১৭..." className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">অবস্থা</span>
          <select name="status" defaultValue={params.status} className={field}>
            <option value="">সব</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">ধরন</span>
          <select name="template" defaultValue={params.template} className={field}>
            <option value="">সব</option>
            {[...TEMPLATE_KEYS, "manual"].map((k) => <option key={k} value={k}>{templateLabel(k)}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">থেকে</span>
          <input type="date" name="from" defaultValue={params.from} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">পর্যন্ত</span>
          <input type="date" name="toDate" defaultValue={params.toDate} className={field} />
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
        {hasFilter ? <Link href="/dashboard/sms" className="px-2 py-2 text-default-600 hover:text-primary">রিসেট</Link> : null}
      </form>

      {rows.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">
          {hasFilter ? "এই ফিল্টারে কোনো SMS নেই।" : "এখনো কোনো SMS পাঠানো হয়নি।"}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>
                <th className="px-4 py-3 font-medium">সময়</th>
                <th className="px-4 py-3 font-medium">নম্বর</th>
                <th className="px-4 py-3 font-medium">ধরন</th>
                <th className="px-4 py-3 font-medium">মেসেজ</th>
                <th className="px-4 py-3 font-medium">ক্রেডিট</th>
                <th className="px-4 py-3 font-medium">অবস্থা</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r._id)} className="border-b border-default-100 align-top last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-xs">{formatDhakaDateTime(r.createdAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{r.to}</td>
                  <td className="px-4 py-3 text-xs">{templateLabel(r.template)}</td>
                  <td className="max-w-md px-4 py-3 text-xs text-default-700">{r.body}</td>
                  <td className="px-4 py-3 text-xs">{toBnDigits(r.cost || 0)}{r.segments > 1 ? ` (${toBnDigits(r.segments)} সেগমেন্ট)` : ""}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className={STATUS_CLASS[r.status]}>{STATUS_LABELS[r.status] || r.status}</span>
                    {r.status === "failed" && r.error ? <p className="mt-1 text-danger-600">{r.error}</p> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href(params, { page: page - 1 })} className="text-primary hover:underline">← আগের পাতা</Link> : <span />}
          <span className="text-default-500">পাতা {toBnDigits(page)} / {toBnDigits(pages)}</span>
          {page < pages ? <Link href={href(params, { page: page + 1 })} className="text-primary hover:underline">পরের পাতা →</Link> : <span />}
        </div>
      ) : null}
    </div>
  );
}
