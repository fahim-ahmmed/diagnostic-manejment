"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const TEMPLATES = [
  {
    label: "পেমেন্ট রিমাইন্ডার",
    title: "সাবস্ক্রিপশন মেয়াদ শেষের সতর্কতা",
    severity: "urgent",
    message: "আপনার ক্লিনিকের সাবস্ক্রিপশন মেয়াদ শীঘ্রই শেষ হয়ে যাচ্ছে। সেবা নিরবচ্ছিন্ন রাখতে অনুগ্রহ করে দ্রুত বিকাশ/নগদে পেমেন্ট সম্পন্ন করুন।",
  },
  {
    label: "মেয়াদ শেষ অ্যালার্ট",
    title: "পেমেন্ট বকেয়া আছে",
    severity: "urgent",
    message: "আপনার মাসিক সাবস্ক্রিপশন মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আজই পেমেন্ট করে TrxID সাবমিট করুন, অন্যথায় অ্যাকাউন্ট সাময়িকভাবে বন্ধ হয়ে যাবে।",
  },
  {
    label: "সিস্টেম আপডেট",
    title: "সফটওয়্যার আপডেট নোটিশ",
    severity: "info",
    message: "নতুন ফিচার যুক্ত করা হয়েছে। কোনো সমস্যার সম্মুখীন হলে সাপোর্ট নম্বরে যোগাযোগ করুন।",
  },
];

export default function SuperAdminNoticesView({ clinics, notices, initialClinicId = "" }) {
  const router = useRouter();
  const [targetType, setTargetType] = useState(initialClinicId ? "clinic" : "all");
  const [clinicId, setClinicId] = useState(initialClinicId);
  const [title, setTitle] = useState("জরুরি নোটিশ");
  const [severity, setSeverity] = useState("warning");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  async function sendNotice(e) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/super-admin/notices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType, clinicId, title, severity, message }),
    });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) {
      setMessage("");
      setToast("নোটিশ সফলভাবে পাঠানো হয়েছে!");
      setTimeout(() => setToast(""), 3000);
      router.refresh();
    } else {
      setToast(d.message || "নোটিশ পাঠানো যায়নি");
    }
  }

  async function deleteNotice(id) {
    await fetch(`/api/super-admin/notices?id=${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">নোটিশ সেন্টার</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          সব ক্লিনিকে একসাথে অথবা যেকোনো একটি নির্দিষ্ট ক্লিনিকের ড্যাশবোর্ডে সরাসরি নোটিশ পাঠান।
        </p>
      </div>

      {toast ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
          {toast}
        </div>
      ) : null}

      <form onSubmit={sendNotice} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">নতুন নোটিশ পাঠান</h2>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATES.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => {
                  setTitle(t.title);
                  setSeverity(t.severity);
                  setMessage(t.message);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-800"
              >
                + {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">কাকে পাঠাবেন?</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetType("all")}
                className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  targetType === "all" ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600"
                }`}
              >
                🌐 সব ক্লিনিক
              </button>
              <button
                type="button"
                onClick={() => setTargetType("clinic")}
                className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  targetType === "clinic" ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600"
                }`}
              >
                🏥 নির্দিষ্ট ক্লিনিক
              </button>
            </div>
          </div>

          {targetType === "clinic" ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-700">ক্লিনিক সিলেক্ট করুন *</span>
              <select
                required
                value={clinicId}
                onChange={(e) => setClinicId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
              >
                <option value="">-- ক্লিনিক বেছে নিন --</option>
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-700">নোটিশের ধরন</span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
              >
                <option value="info">সাধারণ তথ্য (নীল)</option>
                <option value="warning">সতর্কতা (হলুদ)</option>
                <option value="urgent">জরুরি / পেমেন্ট অ্যালার্ট (লাল)</option>
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">শিরোনাম</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </label>

          {targetType === "clinic" ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-700">নোটিশের ধরন</span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
              >
                <option value="urgent">জরুরি / পেমেন্ট অ্যালার্ট (লাল)</option>
                <option value="warning">সতর্কতা (হলুদ)</option>
                <option value="info">সাধারণ তথ্য (নীল)</option>
              </select>
            </label>
          ) : null}

          <label className="flex flex-col gap-1 text-sm md:col-span-2">
            <span className="font-semibold text-slate-700">নোটিশের বার্তা *</span>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="ক্লিনিকের ড্যাশবোর্ডে যা দেখাতে চান তা লিখুন..."
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </label>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? "পাঠানো হচ্ছে..." : "নোটিশ প্রকাশ করুন"}
          </button>
        </div>
      </form>

      {/* সক্রিয় নোটিশ তালিকা */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold text-slate-900">চলমান নোটিশ ({notices.length})</h2>
        {notices.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">এখনো কোনো নোটিশ পাঠানো হয়নি।</p>
        ) : (
          <div className="space-y-3">
            {notices.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
                  n.severity === "urgent"
                    ? "border-rose-200 bg-rose-50/50"
                    : n.severity === "warning"
                    ? "border-amber-200 bg-amber-50/50"
                    : "border-sky-200 bg-sky-50/50"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {n.targetType === "all" ? "🌐 সব ক্লিনিক" : `🏥 ${n.clinicName}`}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{n.title}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{n.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteNotice(n.id)}
                  className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  মুছুন
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
