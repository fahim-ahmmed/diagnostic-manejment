"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PLANS } from "@/lib/config/plans.config.js";

function fmtDate(d) {
  if (!d) return "-";
  try {
    return new Date(d).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "-";
  }
}

export default function SuperAdminPaymentsView({
  pendingRequests,
  payments,
  unpaidClinics,
  monthlySummary,
  thisMonthTotalBdt,
  allTimeTotalBdt,
}) {
  const router = useRouter();
  const [tab, setTab] = useState(pendingRequests.length > 0 ? "pending" : "paid");
  const [busyId, setBusyId] = useState("");
  const [toast, setToast] = useState("");

  function notify(m) {
    setToast(m);
    setTimeout(() => setToast(""), 3500);
  }

  async function runAction(clinicId, payload, okMsg) {
    setBusyId(clinicId + (payload.requestId || payload.action));
    const res = await fetch(`/api/super-admin/clinics/${clinicId}/quick-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusyId("");
    if (res.ok) {
      notify(okMsg);
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      notify(d.message || "কাজটি করা যায়নি");
    }
  }

  const paidClinicCount = useMemo(() => new Set(payments.map((p) => p.clinicId)).size, [payments]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">পেমেন্ট ও মাসিক আয়</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          কে পেমেন্ট করেছে, কে এখনো দেয়নি, TrxID যাচাই করে অ্যাক্টিভ করা এবং মাস শেষে মোট আয়ের হিসাব।
        </p>
      </div>

      {toast ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
          {toast}
        </div>
      ) : null}

      {/* আয়ের KPI কার্ড */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-700 to-cyan-800 p-5 text-white shadow-sm">
          <p className="text-xs font-semibold text-teal-100">চলতি মাসের মোট আয়</p>
          <p className="mt-1.5 text-3xl font-extrabold">৳{thisMonthTotalBdt.toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-teal-100">মোট পেমেন্ট: {payments.length}টি রেকর্ড</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">সর্বমোট কালেকশন (All Time)</p>
          <p className="mt-1.5 text-3xl font-extrabold text-slate-900">৳{allTimeTotalBdt.toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-emerald-700">পেমেন্ট করা ক্লিনিক: {paidClinicCount}টি</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
          <p className="text-xs font-semibold text-amber-800">অ্যাপ্রুভাল বাকি (TrxID)</p>
          <p className="mt-1.5 text-3xl font-extrabold text-amber-950">{pendingRequests.length}</p>
          <p className="mt-1 text-xs text-amber-800">যাচাই করে ১ ক্লিকে অ্যাক্টিভ করুন</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
          <p className="text-xs font-semibold text-rose-700">পেমেন্ট বাকি / মেয়াদ শেষ</p>
          <p className="mt-1.5 text-3xl font-extrabold text-rose-950">{unpaidClinics.length}</p>
          <p className="mt-1 text-xs text-rose-700">রিনিউ বা নোটিশ পাঠাতে হবে</p>
        </div>
      </div>

      {/* মাসভিত্তিক আয়ের সারাংশ */}
      {monthlySummary.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-bold text-slate-900">মাসভিত্তিক আয়ের হিসাব</h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {monthlySummary.map((m) => (
              <div key={m.month} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-500">{m.month}</p>
                <p className="mt-1 text-lg font-extrabold text-teal-800">৳{m.totalBdt.toLocaleString("en-IN")}</p>
                <p className="text-[11px] text-slate-500">{m.count}টি পেমেন্ট</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* ট্যাব বার */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          ["pending", `পেন্ডিং TrxID (${pendingRequests.length})`],
          ["unpaid", `পেমেন্ট দেয়নি / মেয়াদ শেষ (${unpaidClinics.length})`],
          ["paid", `পেমেন্ট করেছে (${payments.length})`],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === k ? "bg-slate-900 text-white" : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* ট্যাব ১: পেন্ডিং TrxID অ্যাপ্রুভাল */}
      {tab === "pending" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {pendingRequests.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              বর্তমানে কোনো পেন্ডিং পেমেন্ট রিকোয়েস্ট নেই।
            </div>
          ) : (
            pendingRequests.map((r) => (
              <div key={r.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-300 bg-white p-5 shadow-sm">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-extrabold text-slate-900">{r.clinicName}</p>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      {r.method.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">
                    {r.requestType === "bill_topup" ? (
                      <>
                        <span className="mr-1.5 rounded bg-violet-100 px-2 py-0.5 text-xs font-extrabold text-violet-800">
                          বিল টপ-আপ (+{r.extraBills}টি বিল)
                        </span>
                        পরিমাণ: <b className="text-teal-800">৳{r.amountBdt}</b>
                      </>
                    ) : (
                      <>
                        প্যাকেজ: <b>{PLANS[r.plan]?.shortLabel || r.plan}</b> ({r.months} মাস) · পরিমাণ: <b className="text-teal-800">৳{r.amountBdt}</b>
                      </>
                    )}
                  </p>
                  <div className="mt-2 rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-700">
                    <p>প্রেরক নম্বর: <b>{r.senderPhone}</b></p>
                    <p>TrxID: <b className="text-slate-950">{r.trxId}</b></p>
                    <p className="mt-0.5 text-slate-500">সময়: {fmtDate(r.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!!busyId}
                    onClick={() =>
                      r.requestType === "bill_topup"
                        ? runAction(
                            r.clinicId,
                            {
                              action: "approve_bill_topup",
                              extraBills: r.extraBills,
                              amountBdt: r.amountBdt,
                              method: r.method,
                              trxId: r.trxId,
                              requestId: r.id,
                            },
                            `${r.clinicName}-এর অ্যাকাউন্টে +${r.extraBills}টি বিল যোগ হয়েছে!`
                          )
                        : runAction(
                            r.clinicId,
                            {
                              action: "renew",
                              months: r.months,
                              plan: r.plan,
                              amountBdt: r.amountBdt,
                              method: r.method,
                              trxId: r.trxId,
                              requestId: r.id,
                              note: `TrxID অনুমোদিত (${r.senderPhone})`,
                            },
                            `${r.clinicName} অ্যাক্টিভ ও +${r.months} মাস রিনিউ হয়েছে!`
                          )
                    }
                    className="flex-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {r.requestType === "bill_topup"
                      ? `✓ Approve ও +${r.extraBills}টি বিল যোগ করুন`
                      : `✓ Approve ও অ্যাক্টিভ করুন (+${r.months} মাস)`}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyId}
                    onClick={() =>
                      runAction(r.clinicId, { action: "reject_request", requestId: r.id }, "রিকোয়েস্ট বাতিল করা হয়েছে")
                    }
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* ট্যাব ২: যারা পেমেন্ট করেনি / মেয়াদ শেষ */}
      {tab === "unpaid" ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">ক্লিনিক</th>
                <th className="px-4 py-3 font-semibold">প্যাকেজ ও ফি</th>
                <th className="px-4 py-3 font-semibold">অবস্থা</th>
                <th className="px-4 py-3 font-semibold">মেয়াদ শেষ</th>
                <th className="px-4 py-3 font-semibold text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unpaidClinics.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    সব ক্লিনিকের পেমেন্ট আপ-টু-ডেট আছে!
                  </td>
                </tr>
              ) : (
                unpaidClinics.map((c) => {
                  const p = PLANS[c.plan] || PLANS.basic;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 text-slate-700">{p.shortLabel} · {p.priceLabel}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                          {c.daysLeft !== null && c.daysLeft < 0
                            ? `${Math.abs(c.daysLeft)} দিন ওভারডিউ`
                            : c.daysLeft !== null
                            ? `${c.daysLeft} দিন বাকি`
                            : "বকেয়া"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{fmtDate(c.expiresAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/super-admin/notices?clinicId=${c.id}`}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                          >
                            পেমেন্ট নোটিশ পাঠান
                          </Link>
                          <button
                            type="button"
                            disabled={!!busyId}
                            onClick={() =>
                              runAction(c.id, { action: "renew", months: 1 }, `${c.name} পেমেন্ট রিসিভড ও +৩০ দিন অ্যাক্টিভ!`)
                            }
                            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
                          >
                            পেমেন্ট রিসিভ (+৩০ দিন)
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* ট্যাব ৩: পেমেন্ট করেছে (History) */}
      {tab === "paid" ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">তারিখ</th>
                <th className="px-4 py-3 font-semibold">ক্লিনিক</th>
                <th className="px-4 py-3 font-semibold">মাধ্যম ও TrxID</th>
                <th className="px-4 py-3 font-semibold">মেয়াদ পিরিয়ড</th>
                <th className="px-4 py-3 font-semibold text-right">টাকা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    এখনো কোনো সাবস্ক্রিপশন পেমেন্ট রেকর্ড হয়নি।
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-600">{fmtDate(p.createdAt)}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{p.clinicName}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-bold uppercase text-slate-700">{p.method}</span>
                      {p.txnRef ? <span className="ml-2 font-mono text-slate-600">{p.txnRef}</span> : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {p.periodStart} → {p.periodEnd}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                      ৳{p.amountBdt.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
