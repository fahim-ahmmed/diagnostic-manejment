"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, takaToPaisa, toBnDigits } from "@/lib/money.js";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/billing/constants.js";

export default function DueCollectionBoard({ initialInvoices = [], initialQuery = "", canPay = true, canPrint = true }) {
  const [invoices, setInvoices] = useState(initialInvoices);
  const [search, setSearch] = useState(initialQuery);
  const [activeInv, setActiveInv] = useState(null); // বর্তমানে পেমেন্ট মডালে ওপেন থাকা ইনভয়েস
  const [payAmountTaka, setPayAmountTaka] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [txnRef, setTxnRef] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastReceipt, setLastReceipt] = useState(null); // { id, invoiceNo, amountPaisa, remainingDue }
  const [sessionCollected, setSessionCollected] = useState(0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (inv) =>
        (inv.invoiceNo || "").toLowerCase().includes(q) ||
        (inv.patientName || "").toLowerCase().includes(q) ||
        (inv.patientPhone || "").toLowerCase().includes(q)
    );
  }, [invoices, search]);

  const totalDuePaisa = useMemo(
    () => filtered.reduce((sum, i) => sum + (Number(i.due) || 0), 0),
    [filtered]
  );

  function openPayModal(inv) {
    setError("");
    setActiveInv(inv);
    setPayAmountTaka(String(Math.round((Number(inv.due) || 0) / 100)));
    setPayMethod("cash");
    setTxnRef("");
    setNote("");
  }

  async function submitDuePayment(e) {
    e.preventDefault();
    if (!activeInv) return;
    setError("");

    const amountPaisa = takaToPaisa(payAmountTaka);
    if (!amountPaisa || amountPaisa <= 0) {
      setError("সঠিক টাকার পরিমাণ দিন");
      return;
    }
    if (amountPaisa > activeInv.due) {
      setError(`বকেয়া টাকার (${formatBDT(activeInv.due)}) বেশি জমা দেওয়া যাবে না`);
      return;
    }

    setBusy(true);
    const res = await apiFetch(`/api/v1/invoices/${activeInv.id}/payments`, {
      method: "POST",
      body: {
        amount: amountPaisa,
        method: payMethod,
        txnRef: txnRef.trim() || undefined,
        note: note.trim() || "ডিউ কালেকশন",
      },
    });
    setBusy(false);

    if (!res.ok) {
      setError(res.error || "পেমেন্ট জমা করা যায়নি");
      return;
    }

    const updatedInv = res.data?.invoice;
    const newDue = updatedInv ? Number(updatedInv.due) || 0 : Math.max(0, activeInv.due - amountPaisa);
    const newPaid = updatedInv ? Number(updatedInv.paid) || 0 : activeInv.paid + amountPaisa;

    setSessionCollected((prev) => prev + amountPaisa);
    setLastReceipt({
      id: activeInv.id,
      invoiceNo: activeInv.invoiceNo,
      patientName: activeInv.patientName,
      amountPaisa,
      remainingDue: newDue,
    });

    // পুরো পেইড হয়ে গেলে ডিউ তালিকা থেকে সরে যাবে, আংশিক হলে বাকি কমে আপডেট হবে
    setInvoices((prev) =>
      newDue <= 0
        ? prev.filter((x) => x.id !== activeInv.id)
        : prev.map((x) => (x.id === activeInv.id ? { ...x, paid: newPaid, due: newDue } : x))
    );
    setActiveInv(null);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* সফল পেমেন্টের ব্যানার */}
      {lastReceipt ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-5 py-3.5 shadow-sm">
          <div>
            <p className="text-sm font-extrabold text-emerald-950">
              ✓ ইনভয়েস {lastReceipt.invoiceNo} ({lastReceipt.patientName}) — {formatBDT(lastReceipt.amountPaisa)} জমা হয়েছে!
            </p>
            <p className="text-xs font-semibold text-emerald-800">
              {lastReceipt.remainingDue <= 0
                ? "সম্পূর্ণ বিল পরিশোধিত হয়েছে এবং ডিউ তালিকা থেকে সরানো হয়েছে।"
                : `এখনো বাকি আছে: ${formatBDT(lastReceipt.remainingDue)}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canPrint ? (
              <Link
                href={`/dashboard/billing/${lastReceipt.id}/print`}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
              >
                🖨️ আপডেটেড রিসিট প্রিন্ট করুন
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => setLastReceipt(null)}
              className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-800"
            >
              ✕
            </button>
          </div>
        </div>
      ) : null}

      {/* KPI সামারি */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500">মোট বকেয়া ইনভয়েস</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-600">{toBnDigits(filtered.length)}টি</p>
          <p className="mt-0.5 text-[11px] text-slate-500">বিলিংয়ে ডিউ রাখা রোগী</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm">
          <p className="text-xs font-bold text-rose-700">মোট বকেয়া টাকা</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-rose-700">{formatBDT(totalDuePaisa)}</p>
          <p className="mt-0.5 text-[11px] text-rose-600">আদায়যোগ্য মোট ডিউ</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
          <p className="text-xs font-bold text-emerald-800">এই সেশনে আদায়</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">{formatBDT(sessionCollected)}</p>
          <p className="mt-0.5 text-[11px] text-emerald-700">এখন জমা নেওয়া হয়েছে</p>
        </div>
      </div>

      {/* ইনভয়েস নম্বর দিয়ে দ্রুত সার্চ */}
      <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
        <label className="mb-1.5 block text-xs font-extrabold text-blue-900">
          🔍 ইনভয়েস নম্বর, রোগীর নাম বা মোবাইল দিয়ে বের করুন:
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ইনভয়েস নম্বর লিখুন বা বারকোড স্ক্যান করুন... (যেমন: INV-2026-00012)"
            className="min-w-[260px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-500/20"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              রিসেট
            </button>
          ) : null}
        </div>
      </div>

      {/* বকেয়া তালিকা টেবিল */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
            <tr>
              <th className="px-4 py-3">ইনভয়েস নং</th>
              <th className="px-4 py-3">রোগীর নাম ও মোবাইল</th>
              <th className="px-4 py-3">টেস্টসমূহ</th>
              <th className="px-4 py-3 text-right">মোট বিল</th>
              <th className="px-4 py-3 text-right">জমা</th>
              <th className="px-4 py-3 text-right">বাকি (ডিউ)</th>
              <th className="px-4 py-3 text-right">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <p className="text-sm font-bold text-emerald-700">
                    {search ? "এই ইনভয়েস নম্বরে কোনো বকেয়া নেই।" : "✓ দারুণ! এই মুহূর্তে কোনো বকেয়া বিল নেই।"}
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-blue-50/40">
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-extrabold text-blue-700">{inv.invoiceNo}</span>
                    <p className="mt-0.5 text-[11px] text-slate-500">{inv.date}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{inv.patientName}</p>
                    <p className="font-mono text-[11px] text-slate-500">{inv.patientPhone || "—"}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {inv.testNames.slice(0, 2).map((t, idx) => (
                        <span key={idx} className="max-w-[140px] truncate rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {t}
                        </span>
                      ))}
                      {inv.testNames.length > 2 ? (
                        <span className="text-[11px] font-bold text-slate-500">+{toBnDigits(inv.testNames.length - 2)}</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold text-slate-800">
                    {formatBDT(inv.total)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-700">
                    {formatBDT(inv.paid)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-1 font-mono text-xs font-extrabold text-rose-700">
                      {formatBDT(inv.due)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {canPay ? (
                        <button
                          type="button"
                          onClick={() => openPayModal(inv)}
                          className="rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-blue-800"
                        >
                          💳 বাকি জমা নিন
                        </button>
                      ) : null}
                      {canPrint ? (
                        <Link
                          href={`/dashboard/billing/${inv.id}/print`}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          🖨️
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ডিউ পেমেন্ট কালেকশন মডাল */}
      {activeInv ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-extrabold text-blue-700">
                  {activeInv.invoiceNo}
                </span>
                <h3 className="mt-1 text-lg font-extrabold text-slate-900">{activeInv.patientName}</h3>
                <p className="text-xs text-slate-500">{activeInv.patientPhone || "মোবাইল নেই"}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveInv(null)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
              <div>
                <p className="text-slate-500">মোট বিল</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">{formatBDT(activeInv.total)}</p>
              </div>
              <div>
                <p className="text-slate-500">আগের জমা</p>
                <p className="mt-0.5 font-mono font-bold text-emerald-700">{formatBDT(activeInv.paid)}</p>
              </div>
              <div>
                <p className="font-bold text-rose-600">বাকি (ডিউ)</p>
                <p className="mt-0.5 font-mono text-sm font-extrabold text-rose-700">{formatBDT(activeInv.due)}</p>
              </div>
            </div>

            <form onSubmit={submitDuePayment} className="mt-4 flex flex-col gap-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">পেমেন্টের মাধ্যম</label>
                <div className="flex flex-wrap gap-1.5">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        payMethod === m
                          ? "bg-blue-700 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[m] || m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">জমা টাকা (৳) *</label>
                  <button
                    type="button"
                    onClick={() => setPayAmountTaka(String(Math.round(activeInv.due / 100)))}
                    className="text-[11px] font-bold text-blue-700 hover:underline"
                  >
                    সম্পূর্ণ বাকি ({formatBDT(activeInv.due)})
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min="1"
                  max={Math.ceil(activeInv.due / 100)}
                  value={payAmountTaka}
                  onChange={(e) => setPayAmountTaka(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-extrabold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {payMethod !== "cash" ? (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">ট্রানজেকশন আইডি (ঐচ্ছিক)</label>
                  <input
                    value={txnRef}
                    onChange={(e) => setTxnRef(e.target.value)}
                    placeholder="যেমন: TrxID / কার্ড রেফারেন্স"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-600"
                  />
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">মন্তব্য (ঐচ্ছিক)</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="যেমন: রিপোর্ট নেওয়ার সময় বাকি পরিশোধ"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs outline-none focus:border-blue-600"
                />
              </div>

              {error ? (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {error}
                </p>
              ) : null}

              <div className="mt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveInv(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy ? "জমা হচ্ছে..." : "✓ পেমেন্ট কনফার্ম করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
