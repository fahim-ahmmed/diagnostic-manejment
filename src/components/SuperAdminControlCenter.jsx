"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PLANS } from "@/lib/config/plans.config.js";

const STATE_BADGE = {
  trial: "bg-sky-50 text-sky-700 border-sky-200",
  ok: "bg-emerald-50 text-emerald-700 border-emerald-200",
  upcoming: "bg-amber-50 text-amber-800 border-amber-200",
  grace: "bg-orange-50 text-orange-800 border-orange-200",
  expired: "bg-rose-50 text-rose-700 border-rose-200",
  suspended: "bg-slate-100 text-slate-700 border-slate-300",
  no_expiry: "bg-slate-50 text-slate-600 border-slate-200",
};

const STATE_LABEL = {
  trial: "৭ দিনের ট্রায়াল",
  ok: "রানিং (সক্রিয়)",
  upcoming: "শীঘ্রই শেষ",
  grace: "গ্রেস সময়",
  expired: "মেয়াদ শেষ",
  suspended: "স্থগিত",
  no_expiry: "মেয়াদ নেই",
};

const PLAN_BADGE = {
  basic: "bg-slate-100 text-slate-800 border-slate-200",
  standard: "bg-teal-50 text-teal-800 border-teal-200",
  premium: "bg-violet-50 text-violet-800 border-violet-200",
  custom: "bg-amber-50 text-amber-800 border-amber-200",
};

function fmtDate(d) {
  if (!d) return "সেট করা নেই";
  try {
    return new Date(d).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "-";
  }
}

export default function SuperAdminControlCenter({ clinics, rootDomain }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [toast, setToast] = useState("");

  const stats = useMemo(() => {
    let active = 0, trial = 0, expiring = 0, expired = 0, suspended = 0;
    for (const c of clinics) {
      if (c.uiState === "suspended") suspended++;
      else if (c.uiState === "expired" || c.uiState === "grace") expired++;
      else if (c.uiState === "upcoming") expiring++;
      else if (c.uiState === "trial") trial++;
      else active++;
    }
    return { total: clinics.length, running: active + trial + expiring, trial, expiring, expired, suspended };
  }, [clinics]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clinics.filter((c) => {
      if (filter === "running" && !["ok", "trial", "upcoming", "no_expiry"].includes(c.uiState)) return false;
      if (filter === "trial" && c.uiState !== "trial") return false;
      if (filter === "expiring" && c.uiState !== "upcoming") return false;
      if (filter === "expired" && !["expired", "grace"].includes(c.uiState)) return false;
      if (filter === "suspended" && c.uiState !== "suspended") return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.customDomain || "").toLowerCase().includes(q)
      );
    });
  }, [clinics, search, filter]);

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }

  async function runAction(clinicId, payload, successMsg) {
    setBusyId(clinicId + payload.action);
    const res = await fetch(`/api/super-admin/clinics/${clinicId}/quick-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusyId("");
    if (res.ok) {
      notify(successMsg);
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      notify(d.message || "কাজটি সম্পন্ন করা যায়নি");
    }
  }

  function copyUrl(c) {
    const host = c.customDomain || (rootDomain ? `${c.slug}.${rootDomain}` : c.slug);
    const url = host.startsWith("http") ? host : `https://${host}`;
    navigator.clipboard?.writeText(url);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(""), 1800);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* হেডার */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">ক্লিনিক সমূহ</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            সব ক্লিনিকের প্যাকেজ, সাবস্ক্রিপশন মেয়াদ ও স্ট্যাটাস এখান থেকে নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <Link
          href="/super-admin/clinics/new"
          className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800"
        >
          + নতুন ক্লিনিক যোগ করুন
        </Link>
      </div>

      {toast ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
          {toast}
        </div>
      ) : null}

      {/* ক্লিনিক সামারি কার্ডস */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">মোট নিবন্ধিত ক্লিনিক</p>
          <p className="mt-1.5 text-3xl font-extrabold text-slate-900">{stats.total}</p>
          <p className="mt-1 text-xs font-medium text-emerald-700">রানিং আছে: {stats.running}টি</p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-sm">
          <p className="text-xs font-semibold text-sky-700">৭ দিনের ট্রায়াল</p>
          <p className="mt-1.5 text-3xl font-extrabold text-sky-950">{stats.trial}</p>
          <p className="mt-1 text-xs text-sky-700">নতুন চালু হওয়া ক্লিনিক</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <p className="text-xs font-semibold text-amber-800">শীঘ্রই মেয়াদ শেষ</p>
          <p className="mt-1.5 text-3xl font-extrabold text-amber-950">{stats.expiring}</p>
          <p className="mt-1 text-xs text-amber-800">৭ দিনের মধ্যে রিনিউ লাগবে</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
          <p className="text-xs font-semibold text-rose-700">মেয়াদ শেষ / স্থগিত</p>
          <p className="mt-1.5 text-3xl font-extrabold text-rose-950">{stats.expired + stats.suspended}</p>
          <p className="mt-1 text-xs text-rose-700">মেয়াদ শেষ: {stats.expired} · স্থগিত: {stats.suspended}</p>
        </div>
      </div>

      {/* ফিল্টার ও সার্চ */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            ["all", `সব (${stats.total})`],
            ["running", `রানিং (${stats.running})`],
            ["trial", `ট্রায়াল (${stats.trial})`],
            ["expiring", `শীঘ্রই শেষ (${stats.expiring})`],
            ["expired", `মেয়াদ শেষ (${stats.expired})`],
            ["suspended", `স্থগিত (${stats.suspended})`],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filter === k ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ক্লিনিকের নাম বা ঠিকানা খুঁজুন..."
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 sm:w-64"
        />
      </div>

      {/* ক্লিনিক টেবিল */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3.5 font-semibold">ক্লিনিক ও ঠিকানা</th>
              <th className="px-4 py-3.5 font-semibold">প্যাকেজ</th>
              <th className="px-4 py-3.5 font-semibold">সাবস্ক্রিপশন অবস্থা</th>
              <th className="px-4 py-3.5 font-semibold">মেয়াদ ও বাকি দিন</th>
              <th className="px-4 py-3.5 font-semibold text-right">কুইক অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                  কোনো ক্লিনিক পাওয়া যায়নি।
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const planDef = PLANS[c.plan] || PLANS.basic;
                const host = c.customDomain || (rootDomain ? `${c.slug}.${rootDomain}` : c.slug);
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono">{host}</span>
                        <button
                          type="button"
                          onClick={() => copyUrl(c)}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                        >
                          {copiedId === c.id ? "কপিড!" : "কপি"}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${PLAN_BADGE[c.plan] || PLAN_BADGE.basic}`}>
                        {planDef.shortLabel} · {planDef.priceLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATE_BADGE[c.uiState] || STATE_BADGE.ok}`}>
                        {STATE_LABEL[c.uiState] || c.uiState}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{fmtDate(c.subscription?.expiresAt)}</p>
                      <p className={`text-xs font-semibold ${
                        c.daysLeft !== null && c.daysLeft <= 0
                          ? "text-rose-600"
                          : c.daysLeft !== null && c.daysLeft <= 7
                          ? "text-amber-700"
                          : "text-emerald-700"
                      }`}>
                        {c.daysLeft === null
                          ? "সীমাহীন"
                          : c.daysLeft < 0
                          ? `${Math.abs(c.daysLeft)} দিন আগে মেয়াদ শেষ`
                          : c.daysLeft === 0
                          ? "আজই মেয়াদ শেষ"
                          : `${c.daysLeft} দিন বাকি`}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={!!busyId}
                          onClick={() =>
                            runAction(c.id, { action: "renew", months: 1 }, `${c.name} — +৩০ দিন রিনিউ হয়েছে!`)
                          }
                          className="rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          +৩০ দিন
                        </button>
                        <Link
                          href={`/super-admin/notices?clinicId=${c.id}`}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          নোটিশ
                        </Link>
                        {c.status === "suspended" ? (
                          <button
                            type="button"
                            disabled={!!busyId}
                            onClick={() => runAction(c.id, { action: "activate" }, `${c.name} চালু হয়েছে`)}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            চালু
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!!busyId}
                            onClick={() => runAction(c.id, { action: "suspend" }, `${c.name} স্থগিত হয়েছে`)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            স্থগিত
                          </button>
                        )}
                        <Link
                          href={`/super-admin/clinics/${c.id}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          এডিট
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
