import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import TestTemplate from "@/lib/models/TestTemplate.js";
import { toBnDigits } from "@/lib/money.js";

export const metadata = { title: "টেস্ট টেমপ্লেট" };

export default async function TemplatesPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "lab.view" });
  const canEdit = hasPermission(role, "lab.approve");
  const sp = await searchParams;
  const q = (sp?.q || "").trim().toLowerCase();
  await connectDB();

  const [tests, templates] = await Promise.all([
    scoped(Test, clinicId).find({ active: true }).select("code name category").sort({ category: 1, name: 1 }).lean(),
    scoped(TestTemplate, clinicId).find().select("testId parameters").lean(),
  ]);
  const counts = new Map(templates.map((t) => [String(t.testId), t.parameters?.length ?? 0]));
  const list = q ? tests.filter((t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q)) : tests;
  const withTpl = tests.filter((t) => counts.get(String(t._id))).length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">টেস্ট টেমপ্লেট</h1>
        <p className="mt-1 text-sm text-default-500">
          প্রতিটা টেস্টের ফলাফলের ঘর, একক, বয়স/লিঙ্গ অনুযায়ী রেফারেন্স রেঞ্জ ও ক্রিটিক্যাল মান। টেমপ্লেট আছে {toBnDigits(withTpl)}/{toBnDigits(tests.length)}টির।
          টেমপ্লেট না থাকলে একটা সাধারণ “ফলাফল” ঘর আসে।
        </p>
      </div>
      <form method="get" className="flex gap-3 text-sm">
        <input name="q" defaultValue={sp?.q || ""} placeholder="নাম বা কোড" className="w-72 rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary" />
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">খুঁজুন</button>
      </form>
      {list.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো সক্রিয় টেস্ট নেই।</p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>
                <th className="px-4 py-3 font-medium">কোড</th>
                <th className="px-4 py-3 font-medium">টেস্ট</th>
                <th className="px-4 py-3 font-medium">ক্যাটাগরি</th>
                <th className="px-4 py-3 font-medium">প্যারামিটার</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {list.map((t) => {
                const n = counts.get(String(t._id)) ?? 0;
                return (
                  <tr key={String(t._id)} className="border-b border-default-100 last:border-0">
                    <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
                    <td className="px-4 py-3">{t.name}</td>
                    <td className="px-4 py-3 text-default-600">{t.category}</td>
                    <td className="px-4 py-3">{n ? `${toBnDigits(n)}টি` : <span className="text-default-400">নেই</span>}</td>
                    <td className="px-4 py-3 text-right">
                      {canEdit ? <Link href={`/dashboard/lab/templates/${String(t._id)}`} className="text-primary hover:underline">{n ? "এডিট" : "বানান"}</Link> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
