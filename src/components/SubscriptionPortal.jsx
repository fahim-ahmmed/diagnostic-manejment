"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PLANS, BILL_TOPUP_PACKS } from "@/lib/config/plans.config.js";
import { toBnDigits } from "@/lib/money.js";

export default function SubscriptionPortal({
  clinic,
  subInfo,
  nextRenewDate,
  platformSettings,
  recentRequests = [],
  billUsage = { used: 0, unlimited: false, baseLimit: 400, extraBills: 0, totalAllowed: 400 },
}) {
  const router = useRouter();
  const [mode, setMode] = useState("plan_renew"); // "plan_renew" | "bill_topup"
  const [selectedPlan, setSelectedPlan] = useState(clinic?.plan || "standard");
  const [selectedPack, setSelectedPack] = useState(BILL_TOPUP_PACKS[0].id);
  const [months, setMonths] = useState(1);
  const [method, setMethod] = useState("bkash");
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const curPlanKey = clinic?.plan || "basic";
  const pct = billUsage.unlimited
    ? 0
    : Math.min(100, Math.round((billUsage.used / Math.max(1, billUsage.totalAllowed)) * 100));
  const remaining = billUsage.unlimited ? null : Math.max(0, billUsage.totalAllowed - billUsage.used);

  const activePack = BILL_TOPUP_PACKS.find((p) => p.id === selectedPack) || BILL_TOPUP_PACKS[0];
  const payableBdt =
    mode === "bill_topup"
      ? activePack.priceBdt
      : (PLANS[selectedPlan]?.priceBdt || 990) * months;

  async function submitRequest(e) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/v1/subscription/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: mode,
          plan: selectedPlan,
          months,
          packId: activePack.id,
          extraBills: activePack.bills,
          amountBdt: payableBdt,
          method,
          senderPhone,
          trxId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.message || "রিকোয়েস্ট পাঠানো যায়নি");
      } else {
        setMsg(
          mode === "bill_topup"
            ? `অতিরিক্ত ${toBnDigits(activePack.bills)}টি বিলের টপ-আপ রিকোয়েস্ট জমা হয়েছে! মাদার অ্যাকাউন্ট থেকে অনুমোদন হলেই যোগ হয়ে যাবে।`
            : "পেমেন্ট রিকোয়েস্ট সফলভাবে জমা হয়েছে! মাদার অ্যাকাউন্ট থেকে যাচাই করে অ্যাক্টিভ করা হবে।"
        );
        setSenderPhone("");
        setTrxId("");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* হেডার */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            সাবস্ক্রিপশন ও প্যাকেজ পোর্টাল
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            বর্তমান প্যাকেজ: <b className="text-teal-700">{PLANS[curPlanKey]?.label}</b>
            {nextRenewDate ? ` · পরবর্তী রিনিউ: ${nextRenewDate}` : ""}
            {subInfo?.daysLeft !== null && subInfo?.daysLeft !== undefined
              ? ` · বাকি ${toBnDigits(Math.max(0, subInfo.daysLeft))} দিন`
              : ""}
          </p>
        </div>
      </div>

      {/* মাসিক বিল লিমিট ইউসেজ ব্যানার (ইমেজের মতো) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="min-w-[260px] flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-extrabold text-slate-900">
              {billUsage.unlimited
                ? `চলতি মাসে ব্যবহৃত বিল: ${toBnDigits(billUsage.used)}টি (আনলিমিটেড)`
                : `মাসিক বিল লিমিট ব্যবহার: ${toBnDigits(billUsage.used)} / ${toBnDigits(billUsage.totalAllowed)}টি বিল`}
            </p>
            {!billUsage.unlimited ? (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                  pct >= 90
                    ? "bg-rose-50 text-rose-700"
                    : pct >= 75
                    ? "bg-amber-50 text-amber-800"
                    : "bg-teal-50 text-teal-700"
                }`}
              >
                {toBnDigits(pct)}% ব্যবহৃত
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                PRO UNLIMITED
              </span>
            )}
          </div>

          {!billUsage.unlimited ? (
            <>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full rounded-full transition-all ${
                    pct >= 90 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-teal-600"
                  }`}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                এই মাসে বাকি আছে: <b className="text-slate-800">{toBnDigits(remaining)}টি বিল</b>
                {billUsage.extraBills > 0
                  ? ` (এর মধ্যে টপ-আপ বোনাস +${toBnDigits(billUsage.extraBills)}টি)`
                  : ""}
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              আপনার প্রিমিয়াম প্যাকেজে কোনো মাসিক বিল লিমিট নেই—যত খুশি বিল তৈরি করুন।
            </p>
          )}
        </div>

        {!billUsage.unlimited ? (
          <a
            href="#payment-box"
            onClick={() => setMode("bill_topup")}
            className="rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-xs transition hover:bg-amber-400"
          >
            + অতিরিক্ত বিল প্যাক কিনুন (Top-Up)
          </a>
        ) : null}
      </div>

      {/* ৩টি প্রিমিয়াম প্রাইসিং কার্ড (ইমেজের মতো A to Z) */}
      <div className="grid gap-5 lg:grid-cols-3">
        {["basic", "standard", "premium"].map((key) => {
          const p = PLANS[key];
          const isCurrent = curPlanKey === key;
          const isMid = key === "standard";
          const isPrem = key === "premium";

          return (
            <div
              key={key}
              className={`relative flex flex-col justify-between rounded-3xl border p-6 transition ${
                isPrem
                  ? "border-amber-400/70 bg-gradient-to-b from-[#0f172a] via-[#111c33] to-[#0b1324] text-white shadow-xl shadow-slate-900/20"
                  : isMid
                  ? "border-2 border-teal-600 bg-gradient-to-b from-teal-50/40 via-white to-white shadow-lg shadow-teal-900/5"
                  : "border-slate-200 bg-white shadow-xs"
              }`}
            >
              {isMid ? (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-teal-700 px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                  ★ সবচেয়ে জনপ্রিয়
                </span>
              ) : isPrem ? (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-950 shadow-sm">
                  👑 প্রো এন্টারপ্রাইজ
                </span>
              ) : null}

              <div>
                <p className={`text-base font-extrabold ${isPrem ? "text-amber-300" : "text-slate-900"}`}>
                  {p.label}
                </p>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className={`font-mono text-3xl font-extrabold ${isPrem ? "text-amber-400" : "text-slate-900"}`}>
                    ৳{toBnDigits(p.priceBdt.toLocaleString("en-IN"))}
                  </span>
                  <span className={`text-xs font-semibold ${isPrem ? "text-slate-400" : "text-slate-500"}`}>
                    /মাস
                  </span>
                </div>

                <span
                  className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-extrabold ${
                    isPrem
                      ? "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                      : isMid
                      ? "bg-teal-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {p.billLimitLabel}
                </span>

                <p className={`mt-3 text-xs leading-relaxed ${isPrem ? "text-slate-300" : "text-slate-500"}`}>
                  {p.description}
                </p>

                <ul className="mt-5 flex flex-col gap-2.5 text-xs">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <span className={`mt-0.5 font-extrabold ${isPrem ? "text-amber-400" : "text-teal-600"}`}>✓</span>
                      <span className={isPrem ? "text-slate-200" : "text-slate-700"}>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="#payment-box"
                onClick={() => {
                  setMode("plan_renew");
                  setSelectedPlan(key);
                }}
                className={`mt-6 block w-full rounded-xl py-2.5 text-center text-xs font-extrabold transition ${
                  isCurrent
                    ? isPrem
                      ? "border border-amber-400/40 bg-white/10 text-amber-200 hover:bg-white/20"
                      : "border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
                    : isPrem
                    ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                    : isMid
                    ? "bg-teal-700 text-white hover:bg-teal-800"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                {isCurrent ? "বর্তমান প্যাকেজ (রিনিউ করুন)" : `${p.shortLabel} প্যাকেজে আপগ্রেড করুন`}
              </a>
            </div>
          );
        })}
      </div>

      {/* পেমেন্ট ও বিল টপ-আপ রিকোয়েস্ট ফর্ম */}
      <div id="payment-box" className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={submitRequest}
          className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-7"
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode("plan_renew")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                mode === "plan_renew"
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              প্যাকেজ রিনিউ / আপগ্রেড
            </button>
            <button
              type="button"
              onClick={() => setMode("bill_topup")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                mode === "bill_topup"
                  ? "bg-amber-500 text-slate-950"
                  : "border border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              + অতিরিক্ত বিল প্যাক (Top-Up)
            </button>
          </div>

          {msg ? (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
              ✓ {msg}
            </div>
          ) : null}
          {err ? (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              {err}
            </div>
          ) : null}

          {mode === "bill_topup" ? (
            <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
              {BILL_TOPUP_PACKS.map((pk) => (
                <button
                  key={pk.id}
                  type="button"
                  onClick={() => setSelectedPack(pk.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    selectedPack === pk.id
                      ? "border-amber-500 bg-amber-50 ring-2 ring-amber-400/30"
                      : "border-slate-200 bg-white hover:border-amber-300"
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900">{pk.label}</p>
                  <p className="mt-1 font-mono text-base font-extrabold text-teal-700">
                    ৳{toBnDigits(pk.priceBdt)}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500">{pk.sub}</p>
                </button>
              ))}
            </div>
          ) : (
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-bold text-slate-600">প্যাকেজ বাছুন</span>
                <select
                  value={selectedPlan}
                  onChange={(e) => setSelectedPlan(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
                >
                  <option value="basic">স্টার্টার (Starter) — ৳৯৯০/মাস (৪০০ বিল)</option>
                  <option value="standard">প্রোফেশনাল (Pro) — ৳১,৪৯০/মাস (৯০০ বিল)</option>
                  <option value="premium">প্রিমিয়াম (Premium) — ৳১,৯৯০/মাস (আনলিমিটেড)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-bold text-slate-600">সময়কাল (মাস)</span>
                <select
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
                >
                  <option value={1}>১ মাস</option>
                  <option value={3}>৩ মাস</option>
                  <option value={6}>৬ মাস</option>
                  <option value={12}>১২ মাস</option>
                </select>
              </label>
            </div>
          )}

          {/* পেমেন্ট নম্বর ও মাধ্যম */}
          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
            <p className="font-bold text-slate-900">
              মোট পাঠাতে হবে: <span className="font-mono text-base text-teal-700">৳{toBnDigits(payableBdt)}</span>
            </p>
            <div className="mt-1.5 flex flex-wrap gap-4 font-mono text-[11px]">
              {platformSettings?.bkashNumber ? <span>bKash: <b>{platformSettings.bkashNumber}</b></span> : null}
              {platformSettings?.nagadNumber ? <span>Nagad: <b>{platformSettings.nagadNumber}</b></span> : null}
              {platformSettings?.supportPhone ? <span>হেল্পলাইন: <b>{platformSettings.supportPhone}</b></span> : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-slate-600">মাধ্যম</span>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="bank">Bank</option>
                <option value="cash">Cash</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-slate-600">যে নম্বর থেকে পাঠিয়েছেন *</span>
              <input
                required
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-slate-600">TrxID / রেফারেন্স *</span>
              <input
                required
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                placeholder="যেমন: 9X7A2K1P"
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-4 w-full rounded-xl bg-teal-700 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50"
          >
            {busy
              ? "পাঠানো হচ্ছে..."
              : mode === "bill_topup"
              ? `টপ-আপ রিকোয়েস্ট পাঠান (+${toBnDigits(activePack.bills)}টি বিল · ৳${toBnDigits(payableBdt)})`
              : `পেমেন্ট রিকোয়েস্ট পাঠান (৳${toBnDigits(payableBdt)})`}
          </button>
        </form>

        {/* সাম্প্রতিক রিকোয়েস্ট লিস্ট */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-extrabold text-slate-900">সাম্প্রতিক পেমেন্ট ও টপ-আপ রিকোয়েস্ট</h2>
          {recentRequests.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-400">
              এখনো কোনো রিকোয়েস্ট পাঠানো হয়নি।
            </p>
          ) : (
            <div className="mt-3.5 flex flex-col gap-2.5">
              {recentRequests.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {r.requestType === "bill_topup"
                        ? `বিল টপ-আপ (+${toBnDigits(r.extraBills)}টি)`
                        : `প্যাকেজ: ${PLANS[r.plan]?.shortLabel || r.plan}`}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {r.method?.toUpperCase()} · {r.trxId} · ৳{toBnDigits(r.amountBdt)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      r.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : r.status === "rejected"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {r.status === "approved" ? "অনুমোদিত" : r.status === "rejected" ? "বাতিল" : "অপেক্ষমাণ"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
