import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Doctor from "@/lib/models/Doctor.js";
import { scheduleSummary } from "@/lib/catalog/schedule.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import ToggleActive from "@/components/ToggleActive.jsx";

export const metadata = { title: "ডাক্তার ও চেম্বার সময়সূচি" };

export default async function DoctorsPage() {
  const { clinicId, role } = await requireClinicPage({ permission: "doctors.view" });
  const canManage = hasPermission(role, "doctors.manage");
  await connectDB();
  const doctors = await scoped(Doctor, clinicId).find().select("-photo").sort({ sortOrder: 1, name: 1 }).lean();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            ডাক্তার ও চেম্বার সময়সূচি ({toBnDigits(doctors.length)})
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            ডাক্তারদের ভিজিট ফি, চেম্বারের সময় এবং দৈনিক সিরিয়াল লিমিট ব্যবস্থাপনা
          </p>
        </div>
        {canManage ? (
          <Link
            href="/dashboard/doctors/new"
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-800"
          >
            + নতুন ডাক্তার
          </Link>
        ) : null}
      </div>

      {doctors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          এখনো কোনো ডাক্তার যুক্ত করা হয়নি।
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {doctors.map((d) => {
            const id = String(d._id);
            const init = (d.name || "D").trim().charAt(0).toUpperCase();
            const sched = scheduleSummary(d.schedule || []);
            return (
              <div
                key={id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-teal-400"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-base font-extrabold text-teal-800 border border-teal-100">
                    {init}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="truncate text-base font-extrabold text-slate-900">{d.name}</h2>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          d.active !== false
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {d.active !== false ? "সক্রিয়" : "নিষ্ক্রিয়"}
                      </span>
                    </div>
                    {d.degrees ? <p className="mt-0.5 text-xs text-slate-500">{d.degrees}</p> : null}
                    {d.specialty ? (
                      <p className="mt-1 text-xs font-semibold text-teal-700">{d.specialty}</p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-bold text-slate-800">
                        ভিজিট: {formatBDT(d.visitFee || 0)}
                      </span>
                      {sched ? (
                        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                          {sched}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {canManage ? (
                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <ToggleActive url={`/api/v1/doctors/${id}`} active={d.active !== false} />
                    <Link
                      href={`/dashboard/doctors/${id}`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      এডিট
                    </Link>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
