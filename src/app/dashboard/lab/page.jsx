import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import LabRowActions from "@/components/lab/LabRowActions.jsx";
import { LAB_STATUSES, LAB_STATUS_LABELS } from "@/lib/lab/status.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import { isValidDateString } from "@/lib/catalog/schedule.js";
import { formatAge } from "@/lib/patients/age.js";
import { toBnDigits } from "@/lib/money.js";

export const metadata = { title: "ল্যাব টেকনিশিয়ান ওয়ার্কলিস্ট" };

const PAGE_SIZE = 40;
const CHIP = {
  ordered: "bg-slate-100 text-slate-700",
  sample_collected: "bg-amber-100/80 text-amber-800",
  processing: "bg-violet-100 text-violet-800",
  result_entered: "bg-sky-100 text-sky-800",
  approved: "bg-emerald-100 text-emerald-800",
  delivered: "bg-slate-100 text-slate-500",
};

export default async function LabWorklistPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "lab.view" });
  const perms = { entry: hasPermission(role, "lab.entry"), approve: hasPermission(role, "lab.approve") };
  const sp = await searchParams;

  const status = sp?.status === "all" ? "all" : LAB_STATUSES.includes(sp?.status) ? sp.status : "all";
  const q = (sp?.q || "").trim();
  const from = isValidDateString(sp?.from) ? sp.from : "";
  const to = isValidDateString(sp?.to) ? sp.to : "";
  const page = Math.max(1, Number(sp?.page) || 1);

  const filter = {};
  if (status === "pending") filter.status = { $ne: "delivered" };
  else if (status !== "all") filter.status = status;
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { "patient.name": re },
      { "patient.phone": re },
      { "patient.patientNo": re },
      { invoiceNo: re },
      { sampleBarcode: re },
      { testName: re },
      { testCode: re },
    ];
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(`${from}T00:00:00+06:00`);
    if (to) filter.createdAt.$lte = new Date(`${to}T23:59:59.999+06:00`);
  }

  await connectDB();
  const o = scoped(LabOrder, clinicId);
  const [orders, total, allCount, sampleCount, enteredCount, approvedCount, pendingTotal] = await Promise.all([
    o.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    o.countDocuments(filter),
    o.countDocuments({}),
    o.countDocuments({ status: "sample_collected" }),
    o.countDocuments({ status: "result_entered" }),
    o.countDocuments({ status: "approved" }),
    o.countDocuments({ status: { $in: ["ordered", "sample_collected", "processing", "result_entered"] } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const tabHref = (st) => {
    const u = new URLSearchParams({ status: st, ...(q ? { q } : {}) });
    return `/dashboard/lab?${u}`;
  };
  const pageLink = (n) => {
    const u = new URLSearchParams({
      status,
      ...(q ? { q } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      page: String(n),
    });
    return `/dashboard/lab?${u}`;
  };

  const tabs = [
    { key: "all", label: `সব (${toBnDigits(allCount)})` },
    { key: "sample_collected", label: `স্যাম্পল সংগ্রহ (${toBnDigits(sampleCount)})` },
    { key: "result_entered", label: `রেজাল্ট এন্ট্রি (${toBnDigits(enteredCount)})` },
    { key: "approved", label: `অনুমোদিত (${toBnDigits(approvedCount)})` },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* ক্লিন হোয়াইট ল্যাব হেডার + ২টি স্ট্যাটাস পিল (ইমেজ ২-এর ডান পাশের মতো) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          ল্যাব টেকনিশিয়ান ওয়ার্কলিস্ট
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700">
            <b className="font-mono text-slate-900">{toBnDigits(allCount)}</b> মোট টেস্ট
          </span>
          <span className="rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800 border border-amber-200/70">
            <b className="font-mono">{toBnDigits(pendingTotal)}</b> পেন্ডিং
          </span>
        </div>
      </div>

      {/* হরাইজন্টাল আন্ডারলাইন ট্যাবস + সার্চ (ইমেজ ২-এর মতো) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-5">
          {tabs.map((t) => {
            const active = status === t.key;
            return (
              <Link
                key={t.key}
                href={tabHref(t.key)}
                className={`border-b-2 pb-3 text-xs font-bold transition ${
                  active
                    ? "border-violet-800 text-violet-950"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>

        <form method="get" className="mb-2 flex items-center gap-2">
          <input type="hidden" name="status" value={status} />
          <input
            name="q"
            defaultValue={q}
            placeholder="বারকোড, রোগী বা ইনভয়েস খুঁজুন..."
            className="w-56 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs outline-none focus:border-violet-500 focus:bg-white"
          />
          <button
            type="submit"
            className="rounded-full bg-violet-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-violet-900"
          >
            খুঁজুন
          </button>
        </form>
      </div>

      {/* ক্লিন হোয়াইট ল্যাব টেবিল */}
      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          কোনো ল্যাব অর্ডার পাওয়া যায়নি।
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-500">
              <tr>
                <th className="px-4 py-3">নমুনা বারকোড</th>
                <th className="px-4 py-3">ইনভয়েস নং</th>
                <th className="px-4 py-3">রোগীর নাম</th>
                <th className="px-4 py-3">টেস্টের নাম</th>
                <th className="px-4 py-3">স্ট্যাটাস</th>
                <th className="px-4 py-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((x) => {
                const id = String(x._id);
                return (
                  <tr key={id} className="transition hover:bg-violet-50/30">
                    <td className="px-4 py-3.5 font-mono font-bold text-slate-800">
                      #{x.sampleBarcode}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-600">
                      {x.invoiceNo || (x.manual ? "হাতে" : "-")}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{x.patient?.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatAge(x.patient?.age, x.patient?.ageUnit)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800">
                      {x.testName}
                      {x.testCode ? (
                        <span className="ml-1 font-mono text-[10px] text-slate-400">({x.testCode})</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-md px-2.5 py-1 text-[11px] font-bold ${CHIP[x.status] || CHIP.ordered}`}>
                        {LAB_STATUS_LABELS[x.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <LabRowActions id={id} status={x.status} perms={perms} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between text-xs font-bold">
          {page > 1 ? (
            <Link href={pageLink(page - 1)} className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-violet-800 hover:bg-violet-50">
              ← আগের পাতা
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-400">পাতা {toBnDigits(page)} / {toBnDigits(pages)}</span>
          {page < pages ? (
            <Link href={pageLink(page + 1)} className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-violet-800 hover:bg-violet-50">
              পরের পাতা →
            </Link>
          ) : (
            <span />
          )}
        </div>
      ) : null}
    </div>
  );
}
