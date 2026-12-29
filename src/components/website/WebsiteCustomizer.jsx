"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/client-api.js";
import { SECTION_META, WEBSITE_THEMES } from "@/lib/website/defaults.js";
import PublicClinicSite from "@/components/website/PublicClinicSite.jsx";

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-600";

export default function WebsiteCustomizer({ clinic, initialConfig, doctors = [], tests = [], packages = [] }) {
  const [cfg, setCfg] = useState(initialConfig);
  const [tab, setTab] = useState("sections"); // sections | theme | content | blocks
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [newBlock, setNewBlock] = useState({ badge: "", title: "", subtitle: "", ctaText: "বিস্তারিত", ctaLink: "" });

  function update(patch) {
    setCfg((prev) => ({ ...prev, ...patch }));
  }

  function applyTheme(key) {
    const t = WEBSITE_THEMES[key];
    if (!t) return;
    update({
      themePreset: key,
      primaryColor: t.primaryColor,
      secondaryColor: t.secondaryColor,
      accentColor: t.accentColor,
      heroBg: t.heroBg,
    });
  }

  function toggleSection(id) {
    update({
      sections: cfg.sections.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    });
  }

  function moveSection(index, dir) {
    const target = index + dir;
    if (target < 0 || target >= cfg.sections.length) return;
    const next = [...cfg.sections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    update({ sections: next });
  }

  function addCustomBlock(e) {
    e.preventDefault();
    if (!newBlock.title.trim()) return;
    update({
      customBlocks: [
        ...(cfg.customBlocks || []),
        { ...newBlock, id: `blk-${Date.now()}` },
      ],
    });
    setNewBlock({ badge: "", title: "", subtitle: "", ctaText: "বিস্তারিত", ctaLink: "" });
  }

  function removeCustomBlock(id) {
    update({ customBlocks: (cfg.customBlocks || []).filter((b) => b.id !== id) });
  }

  async function save() {
    setSaving(true);
    setMsg("");
    setErr("");
    const res = await apiFetch("/api/v1/website", { method: "PUT", body: cfg });
    setSaving(false);
    if (!res.ok) return setErr(res.error || "সেভ করা যায়নি");
    setCfg(res.data.website);
    setMsg("✓ ওয়েবসাইট সেটিংস সেভ ও লাইভ আপডেট হয়েছে!");
    setTimeout(() => setMsg(""), 3500);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* টপ কন্ট্রোল বার */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2">
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
              className="h-4 w-4 accent-teal-700"
            />
            <span className="text-xs font-extrabold text-teal-950">
              {cfg.enabled ? "🟢 পাবলিক ওয়েবসাইট চালু আছে (হোমপেজে লাইভ)" : "⚪ পাবলিক ওয়েবসাইট বন্ধ আছে"}
            </span>
          </label>
          <a
            href="/site"
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            ↗ ফুল-স্ক্রিন প্রিভিউ
          </a>
        </div>

        <div className="flex items-center gap-2">
          {msg ? <span className="text-xs font-bold text-emerald-700">{msg}</span> : null}
          {err ? <span className="text-xs font-bold text-rose-600">{err}</span> : null}
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? "সেভ হচ্ছে..." : "💾 সেভ ও পাবলিশ করুন"}
          </button>
        </div>
      </div>

      {/* স্প্লিট স্টুডিও: বাম পাশে কাস্টমাইজার (৪ কলাম) + ডান পাশে লাইভ প্রিভিউ (৮ কলাম) */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* কাস্টমাইজার প্যানেল */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-4">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
            {[
              { id: "sections", label: "সেকশন" },
              { id: "theme", label: "থিম/কালার" },
              { id: "content", label: "তথ্য" },
              { id: "blocks", label: "কাস্টম ব্লক" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg py-2 transition ${
                  tab === t.id ? "bg-white text-teal-800 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* ট্যাব ১: সেকশন অন/অফ ও অর্ডার */}
          {tab === "sections" ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-slate-500">
                যেকোনো সেকশন অন/অফ করুন এবং ↑ ↓ বাটনে ক্লিক করে উপরে-নিচে সাজান:
              </p>
              <div className="flex flex-col gap-2">
                {cfg.sections.map((sec, idx) => {
                  const meta = SECTION_META[sec.id] || { label: sec.id, icon: "•" };
                  return (
                    <div
                      key={sec.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                        sec.enabled ? "border-slate-200 bg-white" : "border-slate-200/70 bg-slate-50 opacity-65"
                      }`}
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                        <input
                          type="checkbox"
                          checked={sec.enabled}
                          onChange={() => toggleSection(sec.id)}
                          className="h-4 w-4 accent-teal-700"
                        />
                        <span>{meta.icon}</span>
                        <span className="truncate">{meta.label}</span>
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === cfg.sections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-30"
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <p className="font-extrabold text-slate-700">অতিরিক্ত অপশন</p>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={cfg.showTestPrices}
                    onChange={(e) => update({ showTestPrices: e.target.checked })}
                    className="accent-teal-700"
                  />
                  পাবলিক সাইটে টেস্টের দাম দেখান
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={cfg.showDoctorFees}
                    onChange={(e) => update({ showDoctorFees: e.target.checked })}
                    className="accent-teal-700"
                  />
                  ডাক্তারদের ভিজিট ফি দেখান
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={cfg.showOnlineBooking}
                    onChange={(e) => update({ showOnlineBooking: e.target.checked })}
                    className="accent-teal-700"
                  />
                  অনলাইন সিরিয়াল / বুকিং বাটন দেখান
                </label>
              </div>
            </div>
          ) : null}

          {/* ট্যাব ২: থিম ও কালার পিকার */}
          {tab === "theme" ? (
            <div className="flex flex-col gap-4">
              <div>
                <p className="mb-2 text-xs font-extrabold text-slate-700">রেডিমেড প্রিমিয়াম থিম</p>
                <div className="grid gap-2">
                  {Object.values(WEBSITE_THEMES).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => applyTheme(t.id)}
                      className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                        cfg.themePreset === t.id ? "border-teal-600 bg-teal-50/70 ring-2 ring-teal-500/20" : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">{t.name}</p>
                        <p className="text-[11px] text-slate-500">{t.desc}</p>
                      </div>
                      <div className="flex gap-1">
                        <span style={{ backgroundColor: t.primaryColor }} className="h-5 w-5 rounded-full border border-white shadow" />
                        <span style={{ backgroundColor: t.secondaryColor }} className="h-5 w-5 rounded-full border border-white shadow" />
                        <span style={{ backgroundColor: t.accentColor }} className="h-5 w-5 rounded-full border border-white shadow" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2.5 text-xs font-extrabold text-slate-700">কাস্টম ব্র্যান্ড কালার</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label className="flex flex-col gap-1 font-semibold text-slate-700">
                    <span>প্রাইমারি</span>
                    <input
                      type="color"
                      value={cfg.primaryColor}
                      onChange={(e) => update({ primaryColor: e.target.value })}
                      className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-semibold text-slate-700">
                    <span>সেকেন্ডারি</span>
                    <input
                      type="color"
                      value={cfg.secondaryColor}
                      onChange={(e) => update({ secondaryColor: e.target.value })}
                      className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-semibold text-slate-700">
                    <span>অ্যাকসেন্ট</span>
                    <input
                      type="color"
                      value={cfg.accentColor}
                      onChange={(e) => update({ accentColor: e.target.value })}
                      className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : null}

          {/* ট্যাব ৩: কন্টেন্ট ও ব্যানার তথ্য */}
          {tab === "content" ? (
            <div className="flex max-h-[520px] flex-col gap-3 overflow-y-auto pr-1 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">হিরো ব্যাজ (উপরের ছোট লেখা)</span>
                <input value={cfg.heroBadge} onChange={(e) => update({ heroBadge: e.target.value })} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">মূল শিরোনাম</span>
                <input value={cfg.heroTitle} onChange={(e) => update({ heroTitle: e.target.value })} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">সংক্ষিপ্ত বিবরণ</span>
                <textarea rows={3} value={cfg.heroSubtitle} onChange={(e) => update({ heroSubtitle: e.target.value })} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">ব্যানার ছবির লিংক (ঐচ্ছিক)</span>
                <input value={cfg.heroImageUrl} onChange={(e) => update({ heroImageUrl: e.target.value })} placeholder="https://..." className={inputCls} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-bold text-slate-700">হটলাইন নম্বর</span>
                  <input value={cfg.hotline} onChange={(e) => update({ hotline: e.target.value })} className={inputCls} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold text-slate-700">হোয়াটসঅ্যাপ নম্বর</span>
                  <input value={cfg.whatsapp} onChange={(e) => update({ whatsapp: e.target.value })} className={inputCls} />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">খোলা থাকার সময়</span>
                <input value={cfg.openingHours} onChange={(e) => update({ openingHours: e.target.value })} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">ঠিকানা</span>
                <input value={cfg.address} onChange={(e) => update({ address: e.target.value })} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">আমাদের সম্পর্কে</span>
                <textarea rows={3} value={cfg.aboutText} onChange={(e) => update({ aboutText: e.target.value })} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">ফেসবুক পেজ লিংক</span>
                <input value={cfg.facebookUrl} onChange={(e) => update({ facebookUrl: e.target.value })} placeholder="https://facebook.com/..." className={inputCls} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold text-slate-700">গুগল ম্যাপ Embed লিংক</span>
                <input value={cfg.googleMapEmbedUrl} onChange={(e) => update({ googleMapEmbedUrl: e.target.value })} placeholder="https://www.google.com/maps/embed?..." className={inputCls} />
              </label>
            </div>
          ) : null}

          {/* ট্যাব ৪: কাস্টম অফার / নোটিশ ব্লক */}
          {tab === "blocks" ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-slate-500">
                বিশেষ ডিসকাউন্ট, ক্যাম্পেইন বা নতুন সার্ভিস যোগ করতে নিচের ফর্ম ব্যবহার করুন:
              </p>
              <form onSubmit={addCustomBlock} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <input
                  value={newBlock.badge}
                  onChange={(e) => setNewBlock((p) => ({ ...p, badge: e.target.value }))}
                  placeholder="ব্যাজ (যেমন: ২০% ছাড়)"
                  className={inputCls}
                />
                <input
                  required
                  value={newBlock.title}
                  onChange={(e) => setNewBlock((p) => ({ ...p, title: e.target.value }))}
                  placeholder="শিরোনাম * (যেমন: শুক্রবার ফ্রি ডায়াবেটিস চেকআপ)"
                  className={inputCls}
                />
                <textarea
                  rows={2}
                  value={newBlock.subtitle}
                  onChange={(e) => setNewBlock((p) => ({ ...p, subtitle: e.target.value }))}
                  placeholder="বিবরণ..."
                  className={inputCls}
                />
                <input
                  value={newBlock.ctaText}
                  onChange={(e) => setNewBlock((p) => ({ ...p, ctaText: e.target.value }))}
                  placeholder="বাটনের লেখা (যেমন: বুক করুন)"
                  className={inputCls}
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  + কাস্টম ব্লক যোগ করুন
                </button>
              </form>

              {(cfg.customBlocks || []).length > 0 ? (
                <div className="flex flex-col gap-2">
                  {cfg.customBlocks.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">{b.title}</p>
                        {b.badge ? <p className="text-[11px] text-slate-500">{b.badge}</p> : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCustomBlock(b.id)}
                        className="rounded-lg bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        মুছুন
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* ডান পাশে লাইভ ইন্টারঅ্যাক্টিভ প্রিভিউ */}
        <div className="overflow-hidden rounded-2xl border-2 border-slate-300 bg-white shadow-lg xl:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-4 py-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              <span className="ml-2 font-mono text-[11px] font-bold text-slate-600">
                লাইভ প্রিভিউ — {clinic?.name}
              </span>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
              ● Live Editing
            </span>
          </div>
          <div className="max-h-[680px] overflow-y-auto">
            <PublicClinicSite
              clinic={clinic}
              config={cfg}
              doctors={doctors}
              tests={tests}
              packages={packages}
              previewMode
            />
          </div>
        </div>
      </div>
    </div>
  );
}
