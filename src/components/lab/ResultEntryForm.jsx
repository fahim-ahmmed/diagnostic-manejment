"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { evaluateResults } from "@/lib/lab/ranges.js";
import { canEnterResults, LAB_STATUS_LABELS } from "@/lib/lab/status.js";
import { formatVerifyCode } from "@/lib/lab/verify.js";
import { toBnDigits, formatBDT } from "@/lib/money.js";

const FLAG_STYLE = {
  N: "bg-success-50 text-success-700",
  H: "bg-warning-100 text-warning-800",
  L: "bg-warning-100 text-warning-800",
  C: "bg-danger-100 text-danger-800 font-bold",
};
const FLAG_LABEL = { N: "স্বাভাবিক", H: "বেশি", L: "কম", C: "ক্রিটিক্যাল" };

const input =
  "w-full rounded-medium border border-default-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-primary disabled:bg-default-50";

export default function ResultEntryForm({
  order, parameters, hasTemplate, templateNote, latestVersion, invoice, settings, perms, userId,
}) {
  const router = useRouter();
  const editable = perms.entry && canEnterResults(order.status);

  const initial = useMemo(() => {
    const m = {};
    for (const r of order.results || []) m[r.key] = r.value;
    return m;
  }, [order.results]);

  const [values, setValues] = useState(initial);
  const [note, setNote] = useState(order.resultNote || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [deliverTo, setDeliverTo] = useState(order.patient?.name || "");
  const [confirmDue, setConfirmDue] = useState(false);

  const live = useMemo(() => evaluateResults(parameters, values, order.patient || {}), [parameters, values, order.patient]);
  const rowsToShow = editable ? live.rows : order.results?.length ? order.results : live.rows;

  const dueWarn = invoice && invoice.due > 0;
  const mustConfirmDue = dueWarn && settings.blockReportIfDue;
  const sameUserApprover = settings.requireSeparateApprover && order.enteredBy && order.enteredBy === userId;

  async function run(payload, successMsg) {
    setBusy(true);
    setError("");
    setInfo("");
    const r = await apiFetch(`/api/v1/lab/orders/${order.id}/action`, { method: "POST", body: payload });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    const warnings = r.data.warnings || [];
    setInfo([successMsg, ...warnings].filter(Boolean).join(" · "));
    router.refresh();
    return true;
  }

  async function onReopen() {
    const reason = window.prompt("সংশোধনের কারণ লিখুন (রিপোর্টে ছাপা হবে):");
    if (!reason || !reason.trim()) return;
    await run({ action: "reopen", reason }, "সংশোধনের জন্য খোলা হয়েছে");
  }

  return (
    <div className="flex flex-col gap-6">
      {/* অবস্থা ও দ্রুত কাজ */}
      <section className="flex flex-wrap items-center gap-3 rounded-medium border border-default-200 bg-white p-4">
        <span className="rounded-full bg-default-100 px-3 py-1 text-sm font-medium">{LAB_STATUS_LABELS[order.status]}</span>
        {order.currentVersion > 0 ? <span className="text-sm text-default-600">অনুমোদিত সংস্করণ: {toBnDigits(order.currentVersion)}</span> : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Link href={`/dashboard/lab/orders/${order.id}/label`} className="text-sm text-primary hover:underline">লেবেল প্রিন্ট</Link>
          {order.currentVersion > 0 ? (
            <Link href={`/dashboard/lab/orders/${order.id}/report`} className="text-sm text-primary hover:underline">রিপোর্ট দেখুন/প্রিন্ট</Link>
          ) : null}
          {order.status === "ordered" && perms.entry ? (
            <Button size="sm" color="primary" isLoading={busy} onPress={() => run({ action: "collect" }, "নমুনা নেওয়া হয়েছে")}>নমুনা নেওয়া হয়েছে</Button>
          ) : null}
          {order.status === "sample_collected" && perms.entry ? (
            <Button size="sm" variant="flat" isLoading={busy} onPress={() => run({ action: "process" }, "প্রক্রিয়া শুরু")}>প্রক্রিয়া শুরু</Button>
          ) : null}
        </div>
      </section>

      {order.reopenReason ? (
        <p className="rounded-medium bg-warning-50 p-3 text-sm text-warning-800">
          সংশোধন চলছে। কারণ: {order.reopenReason}। আগের অনুমোদিত সংস্করণ অক্ষত আছে এবং নতুন অনুমোদন না হওয়া পর্যন্ত সেটাই রিপোর্ট।
        </p>
      ) : null}

      {!hasTemplate ? (
        <p className="rounded-medium bg-default-100 p-3 text-sm text-default-700">
          এই টেস্টের জন্য প্যারামিটার টেমপ্লেট নেই, তাই একটা সাধারণ “ফলাফল” ঘর দেখাচ্ছে। রেঞ্জ ও ফ্ল্যাগের জন্য
          {perms.templateEdit ? <> <Link href={`/dashboard/lab/templates/${order.testId}`} className="text-primary underline">টেমপ্লেট বানান</Link></> : " টেমপ্লেট বানাতে হবে"}।
        </p>
      ) : null}

      {/* ফলাফল গ্রিড */}
      {order.status !== "ordered" || (order.results || []).length ? (
        <section className="overflow-hidden rounded-medium border border-default-200 bg-white">
          <h2 className="border-b border-default-200 px-4 py-3 text-base font-semibold">{order.testName} — ফলাফল</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-default-100 text-default-500">
                <tr>
                  <th className="px-4 py-2 font-medium">পরীক্ষা</th>
                  <th className="px-4 py-2 font-medium">ফলাফল</th>
                  <th className="px-4 py-2 font-medium">একক</th>
                  <th className="px-4 py-2 font-medium">রেফারেন্স রেঞ্জ</th>
                  <th className="px-4 py-2 font-medium">ফ্ল্যাগ</th>
                </tr>
              </thead>
              <tbody>
                {parameters.map((p, i) => {
                  const row = rowsToShow.find((r) => r.key === p.key) || rowsToShow[i] || {};
                  return (
                    <tr key={p.key} className="border-b border-default-100 last:border-0">
                      <td className="px-4 py-2">{p.name}{p.optional ? <span className="ml-1 text-xs text-default-400">(ঐচ্ছিক)</span> : null}</td>
                      <td className="w-56 px-4 py-2">
                        {editable ? (
                          p.type === "select" ? (
                            <select className={input} value={values[p.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))}>
                              <option value="">—</option>
                              {(p.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                            </select>
                          ) : (
                            <input
                              className={input}
                              inputMode={p.type === "number" ? "decimal" : "text"}
                              value={values[p.key] ?? ""}
                              onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))}
                              aria-label={p.name}
                            />
                          )
                        ) : (
                          <span className="font-medium">{row.value || "-"}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-default-600">{p.unit || ""}</td>
                      <td className="px-4 py-2 text-default-600">{row.range || ""}</td>
                      <td className="px-4 py-2">
                        {row.flag ? <span className={`rounded-full px-2 py-0.5 text-xs ${FLAG_STYLE[row.flag]}`}>{FLAG_LABEL[row.flag]}</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-t border-default-100 p-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">মন্তব্য (রিপোর্টে ছাপা হবে)</span>
              <textarea
                rows={2}
                className={input}
                value={note}
                disabled={!editable}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {templateNote ? <p className="mt-2 text-xs text-default-500">টেমপ্লেট নোট: {templateNote}</p> : null}
          </div>
        </section>
      ) : (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-6 text-center text-sm text-default-500">
          আগে নমুনা সংগ্রহ করুন, তারপর ফলাফল লেখা যাবে।
        </p>
      )}

      {editable && live.warnings.length ? (
        <ul className="list-disc rounded-medium bg-warning-50 p-3 pl-6 text-sm text-warning-800">
          {live.warnings.map((w, i) => <li key={i}>{w}</li>)}
        </ul>
      ) : null}
      {editable && live.errors.length ? (
        <ul className="list-disc rounded-medium bg-danger-50 p-3 pl-6 text-sm text-danger-700">
          {live.errors.map((w, i) => <li key={i}>{w}</li>)}
        </ul>
      ) : null}

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {info ? <p className="text-sm text-success">{info}</p> : null}

      {/* কাজের বাটন */}
      <div className="flex flex-wrap items-center gap-3">
        {editable ? (
          <>
            <Button variant="flat" isLoading={busy} onPress={() => run({ action: "save", values, note }, "খসড়া সংরক্ষিত")}>খসড়া সংরক্ষণ</Button>
            <Button color="primary" isLoading={busy} isDisabled={live.errors.length > 0} onPress={() => run({ action: "submit", values, note }, "অনুমোদনের জন্য জমা হয়েছে")}>
              জমা দিন
            </Button>
          </>
        ) : null}

        {order.status === "result_entered" && perms.approve ? (
          <>
            <Button color="success" isLoading={busy} isDisabled={sameUserApprover} onPress={() => run({ action: "approve" }, "অনুমোদিত হয়েছে")}>অনুমোদন করুন</Button>
            {sameUserApprover ? <span className="text-sm text-warning-700">আপনিই ফলাফল লিখেছেন, অন্য একজন অনুমোদন করবেন (নীতি অনুযায়ী)।</span> : null}
          </>
        ) : null}

        {["approved", "delivered"].includes(order.status) && perms.approve ? (
          <Button variant="flat" color="warning" isLoading={busy} onPress={onReopen}>সংশোধনের জন্য খুলুন</Button>
        ) : null}
      </div>

      {/* রিপোর্ট হস্তান্তর */}
      {["approved", "delivered"].includes(order.status) && perms.print ? (
        <section className="flex flex-col gap-3 rounded-medium border border-default-200 bg-white p-4">
          <h2 className="text-base font-semibold">রিপোর্ট হস্তান্তর</h2>
          {dueWarn ? (
            <p className={`rounded-medium p-3 text-sm ${mustConfirmDue ? "bg-danger-50 text-danger-700" : "bg-warning-50 text-warning-800"}`}>
              এই ইনভয়েসে {formatBDT(invoice.due)} বাকি আছে।{mustConfirmDue ? " বাকি আদায় না করে রিপোর্ট দিতে হলে নিচে নিশ্চিত করুন।" : ""}
            </p>
          ) : null}
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">কাকে দেওয়া হলো</span>
              <input className={input} value={deliverTo} onChange={(e) => setDeliverTo(e.target.value)} />
            </label>
            {mustConfirmDue ? (
              <label className="flex items-center gap-2 pb-2 text-sm">
                <input type="checkbox" checked={confirmDue} onChange={(e) => setConfirmDue(e.target.checked)} />
                বাকি থাকা সত্ত্বেও দিচ্ছি
              </label>
            ) : null}
            <Button color="primary" isLoading={busy} isDisabled={mustConfirmDue && !confirmDue} onPress={() => run({ action: "deliver", to: deliverTo }, "হস্তান্তর লগ হয়েছে")}>
              রিপোর্ট দিলাম
            </Button>
          </div>
          {(order.deliveries || []).length ? (
            <ul className="divide-y divide-default-100 text-sm">
              {order.deliveries.map((d, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5">
                  <span>সংস্করণ {toBnDigits(d.version)} · {d.to || "-"} · {d.byName}</span>
                  <span className="text-default-500">{new Date(d.at).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" })}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {latestVersion ? (
        <p className="text-xs text-default-500">
          সর্বশেষ অনুমোদিত সংস্করণের যাচাই কোড: <span className="font-mono">{formatVerifyCode(latestVersion.verifyCode)}</span>
        </p>
      ) : null}
    </div>
  );
}
