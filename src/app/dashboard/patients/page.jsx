import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Patient from "@/lib/models/Patient.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import { formatAge, GENDER_LABELS } from "@/lib/patients/age.js";
import { fromBnDigits, toBnDigits } from "@/lib/money.js";

export const metadata = { title: "রোগী" };

const PAGE_SIZE = 30;

export default async function PatientsPage({ searchParams }) {
  const { clinicId, role, clinic } = await requireClinicPage({ permission: "patients.view" });
  const canManage = hasPermission(role, "patients.manage");
  const canBook = clinic.modules.opd && hasPermission(role, "opd.book");
  const sp = await searchParams;
  const q = fromBnDigits((sp?.q || "").trim());
  const page = Math.max(1, Number(sp?.page) || 1);

  const filter = {};
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: re }, { phone: re }, { patientNo: re }];
  }

  await connectDB();
  const p = scoped(Patient, clinicId);
  const [patients, total] = await Promise.all([
    p.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    p.countDocuments(filter),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (n) => `/dashboard/patients?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">রোগী ({toBnDigits(total)})</h1>
        {canManage ? (
          <Link href="/dashboard/patients/new" className="rounded-medium bg-primary px-4 py-2 text-sm text-white">নতুন রোগী</Link>
        ) : null}
      </div>

      <form method="get" className="flex gap-3 text-sm">
        <input
          name="q"
          defaultValue={q}
          placeholder="নাম, মোবাইল বা রোগী নম্বর"
          className="w-full max-w-md rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary"
        />
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">খুঁজুন</button>
        {q ? <Link href="/dashboard/patients" className="px-2 py-2 text-default-600 hover:text-primary">রিসেট</Link> : null}
      </form>

      {patients.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">
          {q ? "কাউকে পাওয়া যায়নি।" : "এখনো কোনো রোগী নেই।"}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>
                <th className="px-4 py-3 font-medium">রোগী নম্বর</th>
                <th className="px-4 py-3 font-medium">নাম</th>
                <th className="px-4 py-3 font-medium">বয়স/লিঙ্গ</th>
                <th className="px-4 py-3 font-medium">মোবাইল</th>
                <th className="px-4 py-3 font-medium">ঠিকানা</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {patients.map((x) => {
                const id = String(x._id);
                return (
                  <tr key={id} className="border-b border-default-100 last:border-0">
                    <td className="px-4 py-3 font-mono text-xs">{x.patientNo}</td>
                    <td className="px-4 py-3 font-medium">{x.name}</td>
                    <td className="px-4 py-3">{formatAge(x.age, x.ageUnit)} · {GENDER_LABELS[x.gender]}</td>
                    <td className="px-4 py-3">{x.phone || "-"}</td>
                    <td className="max-w-xs truncate px-4 py-3 text-default-600">{x.address || "-"}</td>
                    <td className="space-x-4 whitespace-nowrap px-4 py-3 text-right">
                      <Link href={`/dashboard/patients/${id}`} className="text-primary hover:underline">দেখুন</Link>
                      {canBook ? (
                        <Link href={`/dashboard/appointments/new?patientId=${id}`} className="text-primary hover:underline">সিরিয়াল</Link>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={link(page - 1)} className="text-primary hover:underline">← আগের পাতা</Link> : <span />}
          <span className="text-default-500">পাতা {toBnDigits(page)} / {toBnDigits(pages)}</span>
          {page < pages ? <Link href={link(page + 1)} className="text-primary hover:underline">পরের পাতা →</Link> : <span />}
        </div>
      ) : null}
    </div>
  );
}
