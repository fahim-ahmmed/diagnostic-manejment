import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import TestPackage from "@/lib/models/TestPackage.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import ToggleActive from "@/components/ToggleActive.jsx";

export const metadata = { title: "হেলথ চেকআপ প্যাকেজ" };

export default async function PackagesPage() {
  const { clinicId, role } = await requireClinicPage({ permission: "tests.view" });
  const canManage = hasPermission(role, "tests.manage");
  await connectDB();

  const [packages, tests] = await Promise.all([
    scoped(TestPackage, clinicId).find().sort({ name: 1 }).lean(),
    scoped(Test, clinicId).find().select("name price").lean(),
  ]);
  const testById = new Map(tests.map((t) => [String(t._id), t]));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            হেলথ চেকআপ প্যাকেজ ({toBnDigits(packages.length)})
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            একাধিক টেস্ট একত্রে ডিসকাউন্টেড প্যাকেজ হিসেবে পরিচালনা করুন
          </p>
        </div>
        {canManage ? (
          <Link
            href="/dashboard/packages/new"
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-800"
          >
            + নতুন প্যাকেজ
          </Link>
        ) : null}
      </div>

      {packages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          এখনো কোনো প্যাকেজ যুক্ত করা হয়নি।
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {packages.map((p) => {
            const id = String(p._id);
            const linked = (p.testIds || []).map((tid) => testById.get(String(tid))).filter(Boolean);
            const origSum = linked.reduce((s, t) => s + (Number(t.price) || 0), 0);
            return (
              <div
                key={id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-teal-400"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">{p.name}</h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {toBnDigits(linked.length)}টি টেস্ট অন্তর্ভুক্ত
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        p.active !== false
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {p.active !== false ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </span>
                  </div>

                  {linked.length > 0 ? (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {linked.slice(0, 6).map((t) => (
                        <span
                          key={String(t._id)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {t.name}
                        </span>
                      ))}
                      {linked.length > 6 ? (
                        <span className="rounded-lg bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-700">
                          +{toBnDigits(linked.length - 6)}টি আরও
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                  <div className="flex items-baseline gap-2">
                    {origSum > (Number(p.price) || 0) ? (
                      <span className="font-mono text-xs text-slate-400 line-through">
                        {formatBDT(origSum)}
                      </span>
                    ) : null}
                    <span className="font-mono text-lg font-extrabold text-teal-700">
                      {formatBDT(p.price)}
                    </span>
                  </div>

                  {canManage ? (
                    <div className="flex items-center gap-2">
                      <ToggleActive url={`/api/v1/packages/${id}`} active={p.active !== false} />
                      <Link
                        href={`/dashboard/packages/${id}`}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        এডিট
                      </Link>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
