import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { listReconciliations } from "@/lib/accounts/reconciliation-service.js";
import { isValidDateString, todayDhaka } from "@/lib/accounts/dates.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/accounts/SubNav.jsx";
import { runReconciliationAction, saveReasonAction } from "./actions.js";

export const metadata = { title: "রিকনসিলিয়েশন" };
const input = "rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary";
const STATUS = { ok: ["সব ঠিক ✓", "text-success"], mismatch: ["অমিল ✗", "font-semibold text-danger"], resolved: ["অমিল (কারণসহ)", "text-warning-700"] };

// ফেজ ৪ এর টাকা-ফিল্ড (পয়সা) বনাম সংখ্যা: চেকের expected/actual সবই পয়সা, তবে "count" টাইপের (কমিশন রেকর্ড) নয়
function Money({ v }) {
  return <>{formatBDT(v)}</>;
}

export default async function ReconciliationPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "accounts.view" });
  const canManage = hasPermission(role, "accounts.manage");
  const sp = await searchParams;
  const today = todayDhaka();
  const recs = await listReconciliations(clinicId, 30);
  const selectedDate = isValidDateString(sp?.date) ? sp.date : recs[0]?.date ?? today;
  const rec = recs.find((r) => r.date === selectedDate) ?? null;
  const error = sp?.error ? String(sp.error).slice(0, 300) : "";

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">দৈনিক রিকনসিলিয়েশন</h1>
      <SubNav current="/dashboard/accounts/reconciliation" />

      {canManage ? (
        <form action={runReconciliationAction} className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
          <label className="flex flex-col gap-1"><span className="font-medium">তারিখ</span>
            <input type="date" name="date" defaultValue={selectedDate} max={today} className={input} />
          </label>
          <button type="submit" className="rounded-medium bg-primary px-4 py-2 text-white">চেক চালান</button>
          <p className="text-xs text-default-500">স্বয়ংক্রিয়: <code>POST /api/v1/reconciliation/run</code> (Authorization: Bearer CRON_SECRET)</p>
        </form>
      ) : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}

      {rec ? (
        <section className="flex flex-col gap-4">
          <div
            role={rec.status === "mismatch" ? "alert" : "status"}
            className={`rounded-medium border p-4 ${rec.status === "mismatch" ? "border-danger-400 bg-danger-50" : rec.status === "resolved" ? "border-warning-300 bg-warning-50" : "border-success-300 bg-success-50"}`}
          >
            <p className="text-lg font-semibold">
              {formatDateBn(rec.date)}: {rec.status === "ok" ? "সব চেক ঠিক আছে ✓" : rec.status === "resolved" ? "অমিল আছে, কারণ লেখা হয়েছে" : "অমিল পাওয়া গেছে — কারণ লেখা আবশ্যক"}
            </p>
            <p className="text-xs text-default-600">চালানো: {rec.ranByName} · {rec.source === "cron" ? "স্বয়ংক্রিয়" : "ম্যানুয়াল"}</p>
            {rec.reason ? <p className="mt-2 text-sm">কারণ ({rec.reasonBy}): {rec.reason}</p> : null}
          </div>

          <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-default-200 bg-default-50 text-default-600">
                <tr>{["চেক", "প্রত্যাশিত", "প্রকৃত", "পার্থক্য", "ফলাফল"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rec.checks.map((c) => (
                  <tr key={c.name} className={`border-b border-default-100 align-top ${c.ok ? "" : "bg-danger-50"}`}>
                    <td className="px-4 py-3">
                      {c.label}
                      {c.details?.length ? (
                        <details className="mt-1 text-xs">
                          <summary className="cursor-pointer text-danger">{toBnDigits(c.count)}টি অমিল দেখুন</summary>
                          <ul className="mt-1 list-disc pl-5">
                            {c.details.map((d, i) => (
                              <li key={i}><span className="font-mono">{d.ref}</span>: {d.message} (প্রত্যাশিত {Number.isFinite(d.expected) ? d.expected : "-"}, প্রকৃত {Number.isFinite(d.actual) ? d.actual : "-"})</li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </td>
                    <td className="px-4 py-3"><Money v={c.expected} /></td>
                    <td className="px-4 py-3"><Money v={c.actual} /></td>
                    <td className={`px-4 py-3 ${c.diff ? "font-semibold text-danger" : ""}`}><Money v={c.diff} /></td>
                    <td className={`px-4 py-3 ${c.ok ? "text-success" : "font-semibold text-danger"}`}>{c.ok ? "ঠিক ✓" : "অমিল ✗"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-default-500">টাকার ঘরগুলো পয়সা-ভিত্তিক মোট। “অমিল দেখুন” এ প্রতিটা ইনভয়েস/ক্লোজিংয়ের কারণ (সংখ্যা পয়সায়)।</p>

          {rec.status !== "ok" && canManage ? (
            <form action={saveReasonAction} className="flex flex-col gap-2 rounded-medium border border-danger-300 bg-white p-4 text-sm">
              <input type="hidden" name="id" value={String(rec._id)} />
              <input type="hidden" name="date" value={rec.date} />
              <label className="flex flex-col gap-1">
                <span className="font-medium">অমিলের কারণ (আবশ্যক, কমপক্ষে ৫ অক্ষর)</span>
                <textarea name="reason" required minLength={5} maxLength={500} rows={3} defaultValue={rec.reason} className={input} />
              </label>
              <div><button type="submit" className="rounded-medium bg-danger px-4 py-2 text-white">কারণ জমা দিন</button></div>
            </form>
          ) : null}
        </section>
      ) : (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">এই দিনের জন্য এখনো চেক চালানো হয়নি।</p>
      )}

      <section>
        <h2 className="mb-2 text-base font-semibold">সাম্প্রতিক চেক</h2>
        <ul className="divide-y divide-default-100 rounded-medium border border-default-200 bg-white text-sm">
          {recs.map((r) => (
            <li key={String(r._id)} className="flex items-center justify-between px-4 py-2">
              <a href={`/dashboard/accounts/reconciliation?date=${r.date}`} className="text-primary hover:underline">{formatDateBn(r.date)}</a>
              <span className={STATUS[r.status][1]}>{STATUS[r.status][0]}</span>
            </li>
          ))}
          {recs.length === 0 ? <li className="px-4 py-3 text-default-500">কোনো রেকর্ড নেই</li> : null}
        </ul>
      </section>
    </div>
  );
}
