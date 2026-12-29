"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  MODULES, MODULE_KEYS, enableWithDependencies, disableWithDependents, normalizeModules,
} from "@/lib/config/modules.config.js";
import { PLANS, SELECTABLE_PLAN_KEYS, TRIAL_DAYS, modulesForPlan } from "@/lib/config/plans.config.js";

const fieldClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20";

function defaultTrialDate() {
  const d = new Date();
  d.setDate(d.getDate() + TRIAL_DAYS);
  return d.toISOString().slice(0, 10);
}

function genPass() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#";
  let out = "";
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

const toDateInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

export default function ClinicForm({ mode = "create", clinic = null, rootDomain = "", serverIp = "" }) {
  const router = useRouter();
  const isEdit = mode === "edit";

  // ১. প্যাকেজ ও মেয়াদ
  const [plan, setPlan] = useState(clinic?.plan ?? "");
  const [modules, setModules] = useState(
    clinic ? normalizeModules(clinic.modules) : modulesForPlan("standard")
  );
  const [status, setStatus] = useState(clinic?.status ?? "trial");
  const [expiresAt, setExpiresAt] = useState(
    isEdit ? toDateInput(clinic?.subscription?.expiresAt) : defaultTrialDate()
  );
  const [graceDays, setGraceDays] = useState(String(clinic?.subscription?.graceDays ?? 3));
  const [maxStaff, setMaxStaff] = useState(String(clinic?.limits?.maxStaff ?? 15));
  const [showCustomModules, setShowCustomModules] = useState(isEdit);

  // ২. ক্লিনিক প্রোফাইল ও যোগাযোগ
  const [name, setName] = useState(clinic?.name ?? "");
  const [slug, setSlug] = useState(clinic?.slug ?? "");
  const [phone, setPhone] = useState(clinic?.contact?.phone ?? "");
  const [contactEmail, setContactEmail] = useState(clinic?.contact?.email ?? "");
  const [address, setAddress] = useState(clinic?.contact?.address ?? "");
  const [invoicePrefix, setInvoicePrefix] = useState(clinic?.settings?.invoicePrefix ?? "INV");
  const [workingHour, setWorkingHour] = useState(clinic?.theme?.workingHour ?? "7:00 am to 11:00 pm");
  const [primaryColor, setPrimaryColor] = useState(clinic?.theme?.primaryColor ?? "#0f766e");

  // ৩. নিজস্ব ডোমেইন সেকশন
  const displayRoot = rootDomain || "আপনার-ডোমেইন.com";
  const [hasCustomDomain, setHasCustomDomain] = useState(Boolean(clinic?.customDomain));
  const [customDomain, setCustomDomain] = useState(clinic?.customDomain ?? "");
  const [domainManagedByUs, setDomainManagedByUs] = useState(true);
  const [dnsCheck, setDnsCheck] = useState({ loading: false, result: null });
  const [copiedVal, setCopiedVal] = useState("");

  function copyValue(val, key) {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedVal(key);
    setTimeout(() => setCopiedVal(""), 1800);
  }

  async function checkDomainLive() {
    const clean = customDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!clean) return;
    setDnsCheck({ loading: true, result: null });
    try {
      const res = await fetch(`/api/super-admin/check-domain?domain=${encodeURIComponent(clean)}`);
      const data = await res.json().catch(() => ({}));
      setDnsCheck({ loading: false, result: data });
    } catch {
      setDnsCheck({ loading: false, result: { ok: false, message: "চেক করা যায়নি" } });
    }
  }

  // ৪. ম্যানেজার ও প্রাথমিক স্টাফ
  const [admin, setAdmin] = useState({ name: "", email: "", password: "" });
  const [staff, setStaff] = useState([]);

  // সাকসেস হ্যান্ডওভার কার্ড
  const [createdHandover, setCreatedHandover] = useState(null);
  const [copiedHandover, setCopiedHandover] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function selectPlan(next) {
    setPlan(next);
    setModules(modulesForPlan(next));
    const lim = PLANS[next]?.limits?.maxStaff;
    if (lim) setMaxStaff(String(lim));
  }

  function toggleModule(key, on) {
    setModules((m) => (on ? enableWithDependencies(m, key) : disableWithDependents(m, key)));
  }

  function addStaffRow(role = "receptionist") {
    setStaff((prev) => [...prev, { name: "", email: "", password: genPass(), role, salaryBdt: "" }]);
  }

  function updateStaff(idx, patch) {
    setStaff((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  }

  function removeStaff(idx) {
    setStaff((prev) => prev.filter((_, i) => i !== idx));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!plan) {
      setError("দয়া করে নিচের ৩টি প্যাকেজের (বেসিক / প্রো / প্রিমিয়াম) যেকোনো ১টি সিলেক্ট করুন।");
      return;
    }
    setLoading(true);

    const cleanDomain = hasCustomDomain ? customDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") : "";
    const common = {
      name,
      customDomain: cleanDomain,
      plan,
      modules,
      status,
      expiresAt,
      graceDays: Number(graceDays) || 0,
      maxStaff: Number(maxStaff) || 5,
      contact: { phone, email: contactEmail, address },
      theme: { primaryColor, workingHour },
      settings: { invoicePrefix: invoicePrefix.trim().toUpperCase() || "INV" },
    };

    const payload = isEdit
      ? common
      : {
          ...common,
          slug,
          admin,
          staff: staff
            .filter((s) => s.name.trim() && s.email.trim())
            .map((s) => ({
              name: s.name.trim(),
              email: s.email.trim(),
              password: s.password,
              role: s.role,
              salaryBdt: s.salaryBdt ? Number(s.salaryBdt) : undefined,
            })),
        };

    const res = await fetch(isEdit ? `/api/super-admin/clinics/${clinic.id}` : "/api/super-admin/clinics", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) {
      setError(data.issues?.map((i) => `${i.path}: ${i.message}`).join(" | ") || data.message || "সেভ করা যায়নি");
      return;
    }

    if (isEdit) {
      router.push("/super-admin");
      router.refresh();
      return;
    }

    // নতুন ক্লিনিক সফলভাবে তৈরি হলে ক্লায়েন্টকে পাঠানোর জন্য হ্যান্ডওভার কার্ড দেখান
    const loginUrl = cleanDomain
      ? `https://${cleanDomain}/login`
      : `https://${slug}.${displayRoot}/login`;
    setCreatedHandover({
      clinicName: name,
      planLabel: PLANS[plan]?.label || plan,
      loginUrl,
      customDomain: cleanDomain,
      expiresAt,
      admin,
      staff: payload.staff,
    });
  }

  function copyHandoverText() {
    if (!createdHandover) return;
    const lines = [
      `🏥 *${createdHandover.clinicName}* — আপনার সফটওয়্যার চালু হয়েছে!`,
      `📦 প্যাকেজ: ${createdHandover.planLabel} (${TRIAL_DAYS} দিন ফ্রি ট্রায়াল · মেয়াদ: ${createdHandover.expiresAt})`,
      `🌐 লগইন লিংক: ${createdHandover.loginUrl}`,
      ``,
      `👤 *ম্যানেজার লগইন:*`,
      `ইমেইল: ${createdHandover.admin.email}`,
      `পাসওয়ার্ড: ${createdHandover.admin.password}`,
    ];
    if (createdHandover.staff?.length) {
      lines.push("", "👥 *স্টাফ অ্যাকাউন্ট:*");
      for (const s of createdHandover.staff) {
        const r = s.role === "lab_tech" ? "ল্যাব" : "ফ্রন্টডেস্ক";
        lines.push(`• ${s.name} (${r}) — ${s.email} | পাসওয়ার্ড: ${s.password}`);
      }
    }
    if (createdHandover.customDomain && !domainManagedByUs) {
      lines.push(
        "",
        `🔗 *ডোমেইন (${createdHandover.customDomain}) কানেক্ট করার DNS ভ্যালু:*`,
        serverIp
          ? `Type: A | Host: @ | Value: ${serverIp}`
          : `Type: CNAME | Host: www | Value: ${displayRoot}`
      );
    }
    navigator.clipboard?.writeText(lines.join("\n"));
    setCopiedHandover(true);
    setTimeout(() => setCopiedHandover(false), 2500);
  }

  // তৈরি হওয়ার পর সাকসেস কার্ড
  if (createdHandover) {
    return (
      <div className="rounded-3xl border-2 border-emerald-300 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              ✓ ক্লিনিক সফলভাবে তৈরি হয়েছে!
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900">{createdHandover.clinicName}</h2>
            <p className="text-xs text-slate-500">নিচের তথ্যগুলো কপি করে সরাসরি ক্লায়েন্টের হোয়াটসঅ্যাপে পাঠিয়ে দিন।</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyHandoverText}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-700"
            >
              {copiedHandover ? "✓ কপি হয়েছে!" : "📋 হোয়াটসঅ্যাপের জন্য কপি করুন"}
            </button>
            <button
              type="button"
              onClick={() => {
                router.push("/super-admin");
                router.refresh();
              }}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              ক্লিনিক তালিকায় ফিরুন
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-4 text-sm">
            <p className="text-xs font-bold uppercase text-slate-500">লগইন ও প্যাকেজ</p>
            <p className="mt-1 font-mono text-xs font-bold text-teal-800">{createdHandover.loginUrl}</p>
            <p className="mt-2 text-xs text-slate-700">প্যাকেজ: <b>{createdHandover.planLabel}</b></p>
            <p className="text-xs text-slate-700">ট্রায়াল মেয়াদ শেষ: <b>{createdHandover.expiresAt}</b></p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 text-sm">
            <p className="text-xs font-bold uppercase text-slate-500">ম্যানেজার ও স্টাফ লগইন</p>
            <p className="mt-1 text-xs"><b>ম্যানেজার:</b> {createdHandover.admin.email} / <span className="font-mono">{createdHandover.admin.password}</span></p>
            {createdHandover.staff?.map((s, i) => (
              <p key={i} className="mt-1 text-xs">
                <b>{s.name} ({s.role === "lab_tech" ? "ল্যাব" : "ফ্রন্টডেস্ক"}):</b> {s.email} / <span className="font-mono">{s.password}</span>
              </p>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      {/* ধাপ ১: বাধ্যতামূলক প্যাকেজ সিলেক্টর */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">
            ১. প্যাকেজ নির্বাচন করুন <span className="text-rose-600">*</span>
          </h2>
          <p className="text-xs text-slate-500">
            যেকোনো ১টি প্যাকেজ সিলেক্ট করতে হবে। নতুন ক্লিনিকে অটোমেটিক {TRIAL_DAYS} দিনের ফ্রি ট্রায়াল চালু হবে।
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {SELECTABLE_PLAN_KEYS.map((key) => {
            const p = PLANS[key];
            const active = plan === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectPlan(key)}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition ${
                  active
                    ? "border-teal-600 bg-teal-50/50 ring-2 ring-teal-500/20"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-900">{p.shortLabel}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      active ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}>
                      {p.badge}
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-teal-800">{p.priceLabel}</p>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5">
                        <span className="font-bold text-emerald-600">✓</span>
                        <span>{f}</span>
                      </li>
                    ))}
                    {p.excluded.map((f) => (
                      <li key={f} className="flex items-start gap-1.5 text-slate-400 line-through">
                        <span>✕</span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={`mt-4 rounded-xl py-2 text-center text-xs font-bold ${
                  active ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
                }`}>
                  {active ? "✓ নির্বাচিত প্যাকেজ" : "এই প্যাকেজ সিলেক্ট করুন"}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ধাপ ২: ক্লিনিকের পূর্ণাঙ্গ প্রোফাইল, ঠিকানা ও সেটিংস */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-1 text-base font-bold text-slate-900">২. ক্লিনিকের পূর্ণাঙ্গ তথ্য ও ব্র্যান্ডিং</h2>
        <p className="mb-4 text-xs text-slate-500">এগুলো রিসিট, ল্যাব রিপোর্ট এবং ড্যাশবোর্ডে অটোমেটিক বসে যাবে।</p>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">ক্লিনিক / ডায়াগনস্টিক নাম *</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="যেমন: পপুলার ডায়াগনস্টিক খুলনা" className={fieldClass} />
          </label>

          {!isEdit ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-700">সাবডোমেইন Slug (ইংরেজি) *</span>
              <input
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                placeholder="যেমন: popular-khulna"
                className={fieldClass}
              />
              <span className="text-[11px] font-mono text-slate-500">
                লিংক: {slug || "clinic"}.{rootDomain}
              </span>
            </label>
          ) : null}

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">হটলাইন / মোবাইল নম্বর</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="017XXXXXXXX" className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">ক্লিনিকের ইমেইল</span>
            <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="info@clinic.com" className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1 text-sm md:col-span-2">
            <span className="font-semibold text-slate-700">পূর্ণ ঠিকানা (রিসিট ও রিপোর্টে দেখাবে)</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="যেমন: রয়্যাল মোড়, খুলনা-৯১০০" className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">ইনভয়েস কোড প্রিফিক্স</span>
            <input value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())} placeholder="INV / POP" maxLength={10} className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">অফিস / রিপোর্ট ডেলিভারি সময়</span>
            <input value={workingHour} onChange={(e) => setWorkingHour(e.target.value)} placeholder="7:00 am to 11:00 pm" className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">ব্র্যান্ড থিম কালার</span>
            <div className="flex items-center gap-2">
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 p-1" />
              <input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className={fieldClass} />
            </div>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">অবস্থা</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
              <option value="trial">৭ দিনের ফ্রি ট্রায়াল (Trial)</option>
              <option value="active">সরাসরি সক্রিয় (Active)</option>
              {isEdit ? <option value="suspended">স্থগিত (Suspended)</option> : null}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">মেয়াদ শেষের তারিখ</span>
            <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-slate-700">সর্বোচ্চ স্টাফ লিমিট</span>
            <input type="number" min={1} max={500} value={maxStaff} onChange={(e) => setMaxStaff(e.target.value)} className={fieldClass} />
          </label>
        </div>

        {/* মডিউল কাস্টমাইজেশন */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowCustomModules((v) => !v)}
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            {showCustomModules ? "মডিউল কাস্টমাইজেশন লুকান ▲" : "স্পেশাল মডিউল অন/অফ করতে চান? (ঐচ্ছিক) ▼"}
          </button>
          {showCustomModules ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {MODULE_KEYS.map((key) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium ${
                    modules[key] ? "border-teal-300 bg-teal-50/50 text-teal-900" : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <span>{MODULES[key].label}</span>
                  <input
                    type="checkbox"
                    checked={!!modules[key]}
                    onChange={(e) => toggleModule(key, e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* ধাপ ৩: সহজ কাস্টম ডোমেইন কানেক্ট সেকশন */}
      <section className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/30 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-indigo-950">৩. নিজস্ব ডোমেইন কানেক্ট (Custom Domain)</h2>
            <p className="text-xs text-indigo-800/80">
              ডিফল্ট লিংক: <b>{slug || "clinic"}.{displayRoot}</b> — আলাদা ডোমেইন দিতে চাইলে নিচে চালু করুন।
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-bold text-indigo-900">
            <input
              type="checkbox"
              checked={hasCustomDomain}
              onChange={(e) => setHasCustomDomain(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            <span>আলাদা ডোমেইন যুক্ত করব</span>
          </label>
        </div>

        {hasCustomDomain ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDomainManagedByUs(true)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  domainManagedByUs
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-50"
                }`}
              >
                ✓ আমরাই কিনে দিচ্ছি (আমাদের কাছে থাকবে)
              </button>
              <button
                type="button"
                onClick={() => setDomainManagedByUs(false)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  !domainManagedByUs
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-50"
                }`}
              >
                ক্লায়েন্টের নিজস্ব ডোমেইন
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5 text-sm">
                <span className="font-semibold text-indigo-950">ক্লিনিকের ডোমেইন নাম *</span>
                <div className="flex gap-2">
                  <input
                    required={hasCustomDomain}
                    value={customDomain}
                    onChange={(e) => {
                      setCustomDomain(e.target.value);
                      setDnsCheck({ loading: false, result: null });
                    }}
                    placeholder="যেমন: fahimdiagnostic.com"
                    className={fieldClass}
                  />
                  <button
                    type="button"
                    onClick={checkDomainLive}
                    disabled={dnsCheck.loading || !customDomain.trim()}
                    className="shrink-0 rounded-xl border border-indigo-300 bg-white px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {dnsCheck.loading ? "চেক হচ্ছে..." : "🔍 লাইভ চেক"}
                  </button>
                </div>
                <span className="text-[11px] text-indigo-700">https:// ছাড়া শুধু ডোমেইন লিখুন (www অটো সাপোর্ট করবে)</span>

                {dnsCheck.result ? (
                  <div
                    className={`mt-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      dnsCheck.result.status === "connected"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : dnsCheck.result.status === "pointing_elsewhere"
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {dnsCheck.result.message}
                    {dnsCheck.result.ips?.length ? (
                      <span className="ml-1 font-mono text-[11px] opacity-80">
                        (IP: {dnsCheck.result.ips.join(", ")})
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-indigo-200 bg-white p-3.5 text-xs text-slate-700">
                <p className="font-bold text-indigo-950">📋 ডোমেইন ম্যানেজে (DNS) যে ভ্যালু কপি করে বসাবেন:</p>
                <div className="mt-2 space-y-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11px]">
                    <span>
                      Type: <b>A</b> · Host: <b>@</b> · Value:{" "}
                      <b className="text-indigo-900">{serverIp || "সেটিংসে সার্ভার IP বসান"}</b>
                    </span>
                    {serverIp ? (
                      <button
                        type="button"
                        onClick={() => copyValue(serverIp, "ip")}
                        className="shrink-0 rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-sans font-bold text-white hover:bg-indigo-700"
                      >
                        {copiedVal === "ip" ? "✓ কপি হয়েছে" : "কপি"}
                      </button>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11px]">
                    <span>
                      Type: <b>CNAME</b> · Host: <b>www</b> · Value:{" "}
                      <b className="text-indigo-900">{rootDomain || "সেটিংসে মাদার ডোমেইন বসান"}</b>
                    </span>
                    {rootDomain ? (
                      <button
                        type="button"
                        onClick={() => copyValue(rootDomain, "cname")}
                        className="shrink-0 rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-sans font-bold text-white hover:bg-indigo-700"
                      >
                        {copiedVal === "cname" ? "✓ কপি হয়েছে" : "কপি"}
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-emerald-700 font-medium">
                  {domainManagedByUs
                    ? "✓ বসিয়ে সেভ করলেই অটো কানেক্ট হবে (ক্লায়েন্টের হোয়াটসঅ্যাপে DNS টেক্সট যাবে না)।"
                    : "✓ ক্লায়েন্টের হোয়াটসঅ্যাপ মেসেজে এই DNS ভ্যালু অটো যুক্ত হয়ে যাবে।"}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* ধাপ ৪: ম্যানেজার ও প্রাথমিক স্টাফ অ্যাকাউন্ট (নতুন ক্লিনিকের সময়) */}
      {!isEdit ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">৪. ম্যানেজার ও স্টাফ অ্যাকাউন্ট তৈরি</h2>
              <p className="text-xs text-slate-500">
                ম্যানেজার বাধ্যতামূলক; চাইলে এখান থেকেই ফ্রন্টডেস্ক ও ল্যাব স্টাফদের আইডি-পাসওয়ার্ড একসাথে বানিয়ে দিতে পারেন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdmin((a) => ({ ...a, password: genPass() }))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              🔑 অটো পাসওয়ার্ড তৈরি
            </button>
          </div>

          <div className="grid gap-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-4 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-800">ম্যানেজারের নাম *</span>
              <input required value={admin.name} onChange={(e) => setAdmin({ ...admin, name: e.target.value })} placeholder="যেমন: মো. ফাহিম" className={fieldClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-800">ম্যানেজার লগইন ইমেইল *</span>
              <input required type="email" value={admin.email} onChange={(e) => setAdmin({ ...admin, email: e.target.value })} placeholder="manager@fahim.com" className={fieldClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-800">ম্যানেজার পাসওয়ার্ড (৮+ অক্ষর) *</span>
              <input required minLength={8} value={admin.password} onChange={(e) => setAdmin({ ...admin, password: e.target.value })} placeholder="কমপক্ষে ৮ অক্ষর" className={fieldClass} />
            </label>
          </div>

          {/* প্রাথমিক স্টাফ যোগ করার সেকশন */}
          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">প্রাথমিক স্টাফ অ্যাকাউন্ট (ঐচ্ছিক — {staff.length} জন)</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => addStaffRow("receptionist")}
                  className="rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                >
                  + ফ্রন্টডেস্ক যোগ করুন
                </button>
                <button
                  type="button"
                  onClick={() => addStaffRow("lab_tech")}
                  className="rounded-xl border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-800 hover:bg-violet-100"
                >
                  + ল্যাব টেকনিশিয়ান যোগ করুন
                </button>
              </div>
            </div>

            {staff.length > 0 ? (
              <div className="space-y-3">
                {staff.map((st, idx) => (
                  <div key={idx} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 md:grid-cols-5">
                    <select
                      value={st.role}
                      onChange={(e) => updateStaff(idx, { role: e.target.value })}
                      className={fieldClass}
                    >
                      <option value="receptionist">ফ্রন্টডেস্ক</option>
                      <option value="lab_tech">ল্যাব টেকনিশিয়ান</option>
                    </select>
                    <input
                      required
                      value={st.name}
                      onChange={(e) => updateStaff(idx, { name: e.target.value })}
                      placeholder="স্টাফের নাম"
                      className={fieldClass}
                    />
                    <input
                      required
                      type="email"
                      value={st.email}
                      onChange={(e) => updateStaff(idx, { email: e.target.value })}
                      placeholder="ইমেইল"
                      className={fieldClass}
                    />
                    <input
                      required
                      minLength={8}
                      value={st.password}
                      onChange={(e) => updateStaff(idx, { password: e.target.value })}
                      placeholder="পাসওয়ার্ড"
                      className={fieldClass}
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={st.salaryBdt}
                        onChange={(e) => updateStaff(idx, { salaryBdt: e.target.value })}
                        placeholder="বেতন (৳)"
                        className={fieldClass}
                      />
                      <button
                        type="button"
                        onClick={() => removeStaff(idx)}
                        className="rounded-xl bg-rose-100 px-3 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-200"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => router.push("/super-admin")}
          className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          বাতিল
        </button>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-teal-700 px-7 py-2.5 text-sm font-bold text-white shadow hover:bg-teal-800 disabled:opacity-50"
        >
          {loading ? "সেভ হচ্ছে..." : isEdit ? "পরিবর্তন সেভ করুন" : "ক্লিনিক ও অ্যাকাউন্ট তৈরি করুন"}
        </button>
      </div>
    </form>
  );
}
