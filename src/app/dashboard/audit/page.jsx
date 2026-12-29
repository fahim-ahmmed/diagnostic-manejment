import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { toBnDigits } from "@/lib/money.js";
import { auditFacets, queryAudit } from "@/lib/audit-viewer/service.js";
import { diffObjects, formatDiffValue } from "@/lib/audit-viewer/diff.js";
import { formatDhakaDateTime } from "@/lib/sms/format.js";

export const metadata = { title: "অডিট লগ" };

const KIND = {
  added: { label: "যোগ", cls: "text-success-700" },
  removed: { label: "বাদ", cls: "text-danger-600" },
  changed: { label: "বদল", cls: "text-warning-700" },
};

function href(params, override = {}) {
  const merged = { ...params, ...override };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v) qs.set(k, String(v));
  const s = qs.toString();
  return `/dashboard/audit${s ? `?${s}` : ""}`;
}

export default async function AuditPage({ searchParams }) {
  // শুধু staff.manage (clinic_admin এর "*" আছে)। শুধু-পড়া পেজ।
  const { clinicId } = await requireClinicPage({ permission: "staff.manage" });
  const sp = await searchParams;
  const params = {
    user: (sp?.user || "").trim(),
    entity: sp?.entity || "",
    action: sp?.action || "",
    entityId: (sp?.entityId || "").trim(),
    from: sp?.from || "",
    to: sp?.to || "",
  };
  await connectDB();
  const [result, facets] = await Promise.all([queryAudit(clinicId, params, sp?.page), auditFacets(clinicId)]);
  const hasFilter = Object.values(params).some(Boolean);
  const field = "rounded-medium border border-default-200 bg-white px-3 py-2";

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">অডিট লগ</h1>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">ব্যবহারকারী</span>
          <input name="user" defaultValue={params.user} placeholder="নাম" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">এনটিটি</span>
          <input name="entity" list="audit-entities" defaultValue={params.entity} placeholder="যেমন invoice" className={field} />
          <datalist id="audit-entities">{facets.entities.map((e) => <option key={e} value={e} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">অ্যাকশন</span>
          <input name="action" list="audit-actions" defaultValue={params.action} placeholder="যেমন invoice.cancel" className={field} />
          <datalist id="audit-actions">{facets.actions.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">রেকর্ড ID</span>
          <input name="entityId" defaultValue={params.entityId} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">থেকে</span>
          <input type="date" name="from" defaultValue={params.from} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">পর্যন্ত</span>
          <input type="date" name="to" defaultValue={params.to} className={field} />
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
        {hasFilter ? <Link href="/dashboard/audit" className="px-2 py-2 text-default-600 hover:text-primary">রিসেট</Link> : null}
      </form>

      <p className="text-sm text-default-500">মোট {toBnDigits(result.total)}টি এন্ট্রি</p>

      {result.rows.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">
          {hasFilter ? "এই ফিল্টারে কোনো এন্ট্রি নেই।" : "এখনো কোনো অডিট এন্ট্রি নেই।"}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {result.rows.map((r) => {
            const diff = diffObjects(r.before, r.after);
            return (
              <details key={r.id} className="rounded-medium border border-default-200 bg-white">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                  <span className="whitespace-nowrap text-xs text-default-500">{formatDhakaDateTime(r.createdAt)}</span>
                  <span className="font-mono text-xs font-medium">{r.action}</span>
                  <span className="text-xs text-default-600">{r.entity}{r.entityId ? ` · ${r.entityId}` : ""}</span>
                  <span className="text-xs text-default-600">{r.userName || r.userId || "-"}{r.role ? ` (${r.role})` : ""}</span>
                  {diff.length ? <span className="text-xs text-default-400">{toBnDigits(diff.length)}টি পরিবর্তন</span> : null}
                </summary>
                <div className="border-t border-default-100 px-4 py-3 text-sm">
                  {r.note ? <p className="mb-2 text-default-700">নোট: {r.note}</p> : null}
                  {diff.length === 0 ? (
                    <p className="text-xs text-default-500">before/after এ কোনো তথ্য নেই।</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-default-500">
                          <tr>
                            <th className="py-1 pr-3 font-medium">ফিল্ড</th>
                            <th className="py-1 pr-3 font-medium">আগে</th>
                            <th className="py-1 pr-3 font-medium">পরে</th>
                            <th className="py-1 font-medium" />
                          </tr>
                        </thead>
                        <tbody>
                          {diff.map((d) => (
                            <tr key={d.path} className="border-t border-default-100 align-top">
                              <td className="py-1 pr-3 font-mono">{d.path}</td>
                              <td className="max-w-xs break-words py-1 pr-3 text-danger-700">{formatDiffValue(d.before)}</td>
                              <td className="max-w-xs break-words py-1 pr-3 text-success-700">{formatDiffValue(d.after)}</td>
                              <td className={`whitespace-nowrap py-1 ${KIND[d.kind].cls}`}>{KIND[d.kind].label}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      )}

      {result.pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {result.page > 1 ? <Link href={href(params, { page: result.page - 1 })} className="text-primary hover:underline">← আগের পাতা</Link> : <span />}
          <span className="text-default-500">পাতা {toBnDigits(result.page)} / {toBnDigits(result.pages)}</span>
          {result.page < result.pages ? <Link href={href(params, { page: result.page + 1 })} className="text-primary hover:underline">পরের পাতা →</Link> : <span />}
        </div>
      ) : null}
    </div>
  );
}
