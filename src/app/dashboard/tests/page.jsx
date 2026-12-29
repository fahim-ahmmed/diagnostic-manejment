import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import ToggleActive from "@/components/ToggleActive.jsx";

export const metadata = { title: "টেস্ট ও মূল্য তালিকা" };

const PAGE_SIZE = 50;
const CODE_PILLS = [
  "bg-sky-50 text-sky-700 border-sky-200/80",
  "bg-violet-50 text-violet-700 border-violet-200/80",
  "bg-teal-50 text-teal-700 border-teal-200/80",
  "bg-amber-50 text-amber-800 border-amber-200/80",
  "bg-rose-50 text-rose-700 border-rose-200/80",
];

function href(params, override = {}) {
  const merged = { ...params, ...override };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v) qs.set(k, String(v));
  const s = qs.toString();
  return `/dashboard/tests${s ? `?${s}` : ""}`;
}

export default async function TestsPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "tests.view" });
  const canManage = hasPermission(role, "tests.manage");
  const sp = await searchParams;
  const q = (sp?.q || "").trim();
  const category = sp?.category || "";
  const active = sp?.active === "1" || sp?.active === "0" ? sp.active : "";
  const page = Math.max(1, Number(sp?.page) || 1);

  const filter = {};
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: re }, { code: re }];
  }
  if (category) filter.category = category;
  if (active) filter.active = active === "1";

  await connectDB();
  const t = scoped(Test, clinicId);
  const [tests, total, categories, allCount, inactiveCount, zeroPriceActive] = await Promise.all([
    t.find(filter).sort({ category: 1, name: 1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    t.countDocuments(filter),
    t.distinct("category"),
    t.countDocuments({}),
    t.countDocuments({ active: false }),
    t.countDocuments({ active: true, price: 0 }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const params = { q, category, active };
  const sortedCats = categories.filter(Boolean).sort();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">টেস্ট ও মূল্য তালিকা</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            মোট {toBnDigits(allCount)}টি টেস্ট · নিষ্ক্রিয় {toBnDigits(inactiveCount)}টি
            {zeroPriceActive ? (
              <span className="ml-1 font-semibold text-amber-700">
                · দাম ০ আছে: {toBnDigits(zeroPriceActive)}টি
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/v1/tests/export"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            CSV এক্সপোর্ট
          </a>
          {canManage ? (
            <>
              <Link
                href="/dashboard/tests/import"
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                CSV ইমপোর্ট
              </Link>
              <Link
                href="/dashboard/tests/new"
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-800"
              >
                + নতুন টেস্ট
              </Link>
            </>
          ) : null}
        </div>
      </div>

      {/* ক্যাটাগরি ফিল্টার পিলস (ইমেজ ২-এর মতো) */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={href(params, { category: "", page: "" })}
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
            !category
              ? "bg-teal-700 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          সব টেস্ট ({toBnDigits(allCount)})
        </Link>
        {sortedCats.slice(0, 8).map((c) => (
          <Link
            key={c}
            href={href(params, { category: c, page: "" })}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              category === c
                ? "bg-teal-700 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {c}
          </Link>
        ))}
      </div>

      {/* সার্চ ও স্ট্যাটাস ফিল্টার */}
      <form method="get" className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
        <input type="hidden" name="category" value={category} />
        <input
          name="q"
          defaultValue={q}
          placeholder="টেস্টের নাম বা কোড খুঁজুন..."
          className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-teal-500 focus:bg-white"
        />
        <select
          name="active"
          defaultValue={active}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-teal-500 focus:bg-white"
        >
          <option value="">সব অবস্থা</option>
          <option value="1">সক্রিয়</option>
          <option value="0">নিষ্ক্রিয়</option>
        </select>
        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          ফিল্টার
        </button>
        {q || category || active ? (
          <Link href="/dashboard/tests" className="px-2 py-2 text-xs font-bold text-slate-500 hover:text-slate-900">
            রিসেট
          </Link>
        ) : null}
      </form>

      {/* ক্লিন প্রাইস টেবিল */}
      {tests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {allCount === 0
            ? "এখনো কোনো টেস্ট নেই। CSV ইমপোর্ট করুন বা নতুন টেস্ট যুক্ত করুন।"
            : "এই ফিল্টারে কোনো টেস্ট পাওয়া যায়নি।"}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">কোড</th>
                <th className="px-4 py-3">টেস্টের নাম</th>
                <th className="px-4 py-3">ক্যাটাগরি</th>
                <th className="px-4 py-3">রিপোর্ট সময়</th>
                <th className="px-4 py-3">মূল্য (৳)</th>
                <th className="px-4 py-3">স্ট্যাটাস</th>
                {canManage ? <th className="px-4 py-3 text-right">অ্যাকশন</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tests.map((x, idx) => {
                const id = String(x._id);
                const pillCls = CODE_PILLS[idx % CODE_PILLS.length];
                return (
                  <tr key={id} className={`transition hover:bg-slate-50/70 ${x.active ? "" : "opacity-60"}`}>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${pillCls}`}>
                        {x.code || "TEST"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{x.name}</td>
                    <td className="px-4 py-3 text-slate-600">{x.category}</td>
                    <td className="px-4 py-3 text-slate-500">{x.reportTime || "-"}</td>
                    <td className={`px-4 py-3 font-mono font-extrabold ${x.active && x.price === 0 ? "text-amber-700" : "text-slate-900"}`}>
                      {formatBDT(x.price)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          x.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {x.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                      </span>
                    </td>
                    {canManage ? (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-3">
                          <Link href={`/dashboard/tests/${id}`} className="font-bold text-teal-700 hover:underline">
                            এডিট
                          </Link>
                          <ToggleActive url={`/api/v1/tests/${id}`} active={x.active} />
                        </div>
                      </td>
                    ) : null}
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
            <Link href={href(params, { page: page - 1 })} className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-teal-700 hover:bg-slate-50">
              ← আগের পাতা
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-400">
            পাতা {toBnDigits(page)} / {toBnDigits(pages)}
          </span>
          {page < pages ? (
            <Link href={href(params, { page: page + 1 })} className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-teal-700 hover:bg-slate-50">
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
