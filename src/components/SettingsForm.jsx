"use client";
import { useState } from "react";
import ImageField from "@/components/ImageField.jsx";
import { apiFetch } from "@/lib/client-api.js";

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15";

const PRINT_SIZES = [
  { value: "A4", label: "A4 (ফুল পেজ)" },
  { value: "A5", label: "A5 (হাফ পেজ — বাংলাদেশে জনপ্রিয়)" },
  { value: "thermal80", label: "থার্মাল ৮০mm (POS রসিদ)" },
  { value: "thermal58", label: "থার্মাল ৫৮mm (মিনি রসিদ)" },
];

export default function SettingsForm({ initial }) {
  const [contact, setContact] = useState({ phone: "", email: "", address: "", ...initial.contact });
  const [theme, setTheme] = useState({ logo: "", primaryColor: "#0f766e", headerText: "", footerText: "", ...initial.theme });
  const [settings, setSettings] = useState({
    invoicePrefix: "INV",
    taxPercent: 0,
    printSize: "A4",
    patientPrefix: "P",
    ...initial.settings,
  });
  const [tax, setTax] = useState(String(initial.settings?.taxPercent ?? 0));

  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  const setC = (k) => (v) => setContact((c) => ({ ...c, [k]: v }));
  const setT = (k) => (v) => setTheme((t) => ({ ...t, [k]: v }));
  const setS = (k) => (v) => setSettings((s) => ({ ...s, [k]: v }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const taxNum = Number(tax);
    if (Number.isNaN(taxNum)) {
      setError("ভ্যাটের হার সংখ্যা হতে হবে");
      return;
    }
    setLoading(true);
    const r = await apiFetch("/api/v1/settings", {
      method: "PATCH",
      body: {
        contact: { phone: contact.phone || "", email: contact.email || "", address: contact.address || "" },
        theme: {
          logo: theme.logo || "",
          primaryColor: theme.primaryColor,
          headerText: theme.headerText || "",
          footerText: theme.footerText || "",
        },
        settings: {
          invoicePrefix: settings.invoicePrefix,
          taxPercent: taxNum,
          printSize: settings.printSize,
          patientPrefix: settings.patientPrefix,
        },
      },
    });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaved(true);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">১. ক্লিনিকের যোগাযোগ ও ঠিকানা</h2>
        <p className="mt-0.5 text-xs text-slate-500">এই তথ্যগুলো প্রতিটি বিল/ইনভয়েস এবং ল্যাব রিপোর্টের হেডারে প্রিন্ট হবে।</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ফোন নম্বর</span>
            <input className={inputCls} value={contact.phone} onChange={(e) => setC("phone")(e.target.value)} placeholder="যেমন: 01711-000000, 01811-000000" />
            <span className="text-xs text-slate-400">একাধিক হলে কমা দিয়ে লিখুন</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ইমেইল</span>
            <input type="email" className={inputCls} value={contact.email} onChange={(e) => setC("email")(e.target.value)} placeholder="info@yourclinic.com" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
            <span className="font-semibold text-slate-700">সম্পূর্ণ ঠিকানা</span>
            <input className={inputCls} value={contact.address} onChange={(e) => setC("address")(e.target.value)} placeholder="যেমন: হোল্ডিং ১২, সদর রোড, খুলনা" />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">২. লোগো ও ব্র্যান্ডিং (ইনভয়েস ও রিপোর্ট প্যাড)</h2>
        <p className="mt-0.5 text-xs text-slate-500">ম্যানেজার এখান থেকে যেকোনো সময় লোগো, কালার, হেডার ও ফুটার পরিবর্তন করতে পারবেন।</p>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <ImageField
            label="ক্লিনিকের লোগো"
            value={theme.logo}
            onChange={setT("logo")}
            maxKB={200}
            hint="PNG/JPG/WebP (২০০KB এর নিচে)। লগইন, ড্যাশবোর্ড, ইনভয়েস ও ল্যাব রিপোর্টে বসবে।"
          />
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ব্র্যান্ড কালার</span>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(theme.primaryColor) ? theme.primaryColor : "#0f766e"}
                onChange={(e) => setT("primaryColor")(e.target.value)}
                className="h-11 w-14 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
              />
              <input className={inputCls} value={theme.primaryColor} onChange={(e) => setT("primaryColor")(e.target.value)} placeholder="#0f766e" />
            </div>
            <span className="text-xs text-slate-400">ড্যাশবোর্ড ও প্রিন্টের মূল থিম কালার</span>
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">হেডার লেখা (প্যাডের উপরে)</span>
            <input className={inputCls} value={theme.headerText} onChange={(e) => setT("headerText")(e.target.value)} placeholder="যেমন: গণপ্রজাতন্ত্রী বাংলাদেশ সরকার অনুমোদিত · লাইসেন্স নং: HSM-1234" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ফুটার লেখা (প্যাডের নিচে)</span>
            <input className={inputCls} value={theme.footerText} onChange={(e) => setT("footerText")(e.target.value)} placeholder="যেমন: রিপোর্ট সংগ্রহের সময় রসিদ সঙ্গে আনুন। ধন্যবাদ।" />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">৩. বিলিং ও প্রিন্ট সেটিংস</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ইনভয়েস প্রিফিক্স</span>
            <input className={inputCls} value={settings.invoicePrefix} onChange={(e) => setS("invoicePrefix")(e.target.value)} placeholder="INV" />
            <span className="text-xs text-slate-400">যেমন FDC দিলে বিল নম্বর হবে FDC-2026-000123</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ভ্যাটের হার (%)</span>
            <input className={inputCls} value={tax} onChange={(e) => setTax(e.target.value)} inputMode="decimal" placeholder="0" />
            <span className="text-xs text-slate-400">০ দিলে ভ্যাট যোগ হবে না</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">ডিফল্ট প্রিন্ট পেপার সাইজ</span>
            <select className={inputCls} value={settings.printSize} onChange={(e) => setS("printSize")(e.target.value)}>
              {PRINT_SIZES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-700">রোগী আইডি প্রিফিক্স</span>
            <input className={inputCls} value={settings.patientPrefix} onChange={(e) => setS("patientPrefix")(e.target.value)} placeholder="P" />
          </label>
        </div>
      </section>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      ) : null}
      {saved ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
          ✓ সেটিংস সফলভাবে সেভ হয়েছে!
        </div>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
        >
          {loading ? "সেভ হচ্ছে..." : "সেটিংস সেভ করুন"}
        </button>
      </div>
    </form>
  );
}
