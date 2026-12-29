"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SuperAdminSettingsView({ initial }) {
  const router = useRouter();
  const [form, setForm] = useState({
    mainDomain: "",
    serverIp: "",
    ...initial,
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/super-admin/platform-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (res.ok) {
      setToast("পেমেন্ট, সাপোর্ট ও ডোমেইন ভ্যালু সফলভাবে সেভ হয়েছে!");
      setTimeout(() => setToast(""), 3500);
      router.refresh();
    } else {
      setToast("সেটিংস সেভ করা যায়নি");
    }
  }

  const cls =
    "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-600";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">পেমেন্ট, সাপোর্ট ও ডোমেইন সেটিংস</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          এখানে আপনার মাদার ডোমেইন ও সার্ভার IP একবার সেভ করে রাখলে সব ক্লিনিক ফর্মে অটো কপি করার ভ্যালু দেখাবে।
        </p>
      </div>

      {toast ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
          {toast}
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <div className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-2">
          <div className="md:col-span-2 border-b border-slate-100 pb-2">
            <h2 className="text-base font-bold text-slate-900">১. বিকাশ / নগদ ও সাপোর্ট নম্বর</h2>
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">বিকাশ নম্বর (bKash)</span>
            <input value={form.bkashNumber} onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })} className={cls} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">নগদ নম্বর (Nagad)</span>
            <input value={form.nagadNumber} onChange={(e) => setForm({ ...form, nagadNumber: e.target.value })} className={cls} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">হেল্পলাইন / সাপোর্ট কল নম্বর</span>
            <input value={form.supportPhone} onChange={(e) => setForm({ ...form, supportPhone: e.target.value })} className={cls} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">হোয়াটসঅ্যাপ সাপোর্ট নম্বর</span>
            <input value={form.supportWhatsapp} onChange={(e) => setForm({ ...form, supportWhatsapp: e.target.value })} className={cls} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
            <span className="font-semibold text-slate-700">পেমেন্ট নির্দেশনা</span>
            <textarea
              rows={2}
              value={form.paymentNote}
              onChange={(e) => setForm({ ...form, paymentNote: e.target.value })}
              className={cls}
            />
          </label>
        </div>

        <div className="grid gap-5 rounded-2xl border border-indigo-200 bg-indigo-50/30 p-6 shadow-sm md:grid-cols-2">
          <div className="md:col-span-2 border-b border-indigo-100 pb-2">
            <h2 className="text-base font-bold text-indigo-950">২. মাদার ডোমেইন ও সার্ভার DNS ভ্যালু</h2>
            <p className="text-xs text-indigo-800/80">
              যখনই যে ডোমেইন ও সার্ভারে হোস্ট করবেন, শুধু এখানে বসিয়ে সেভ করে দেবেন — যেকোনো সময় বদলাতে পারবেন।
            </p>
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-indigo-950">মাদার মেইন ডোমেইন (CNAME ভ্যালু)</span>
            <input
              value={form.mainDomain}
              onChange={(e) => setForm({ ...form, mainDomain: e.target.value })}
              placeholder="যেমন: yourdomain.com"
              className={cls}
            />
            <span className="text-[11px] text-slate-500">ক্লিনিক সাবডোমেইন হবে: clinic.{form.mainDomain || "yourdomain.com"}</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-indigo-950">সার্ভার IP অ্যাড্রেস (A রেকর্ড ভ্যালু)</span>
            <input
              value={form.serverIp}
              onChange={(e) => setForm({ ...form, serverIp: e.target.value })}
              placeholder="যেমন: 145.223.100.55 বা 76.76.21.21"
              className={cls}
            />
            <span className="text-[11px] text-slate-500">এই IP-টাই কপি করে প্রতিটি নতুন ডোমেইনের A রেকর্ডে বসাবেন</span>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? "সেভ হচ্ছে..." : "সব সেটিংস সেভ করুন"}
          </button>
        </div>
      </form>
    </div>
  );
}
