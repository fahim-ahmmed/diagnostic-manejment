"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { toBnDigits } from "@/lib/money.js";
import ImageField from "@/components/ImageField.jsx";
import InvoicePaper from "./InvoicePaper.jsx";
import { buildInvoiceView } from "@/lib/billing/print-model.js";
import { SAMPLE_INVOICE, SAMPLE_PAYMENTS } from "@/lib/billing/sample-invoice.js";
import {
  LABEL_DEFAULTS, LABEL_KEYS, PAPER_LABELS, PAPER_SIZES, PRESET_KEYS, PRESET_LABELS, SHOW_KEYS, SHOW_LABELS,
  TABLE_STYLES, TABLE_STYLE_LABELS, FONT_SIZE_MAX, FONT_SIZE_MIN, applyPreset, normalizeTemplateConfig, paperSpec, resolvePaper,
} from "@/lib/billing/template-config.js";

const field = "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
const panel = "flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5";

export default function TemplateEditor({ initial, versions: initialVersions, activeVersion, clinic }) {
  const router = useRouter();
  const [cfg, setCfg] = useState(initial);
  const [versions, setVersions] = useState(initialVersions);
  const [current, setCurrent] = useState(activeVersion);
  const [copy, setCopy] = useState("customer");
  const [dup, setDup] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (patch) => setCfg((c) => ({ ...c, ...patch }));
  const setIn = (key, patch) => setCfg((c) => ({ ...c, [key]: { ...c[key], ...patch } }));

  const view = useMemo(() => {
    const v = buildInvoiceView({
      invoice: SAMPLE_INVOICE, payments: SAMPLE_PAYMENTS, template: cfg, clinic, copy, isDuplicate: dup,
    });
    return v;
  }, [cfg, clinic, copy, dup]);

  const paper = resolvePaper(normalizeTemplateConfig(cfg).config, clinic.settings?.printSize);
  const spec = paperSpec(paper);
  const contentMm = Math.max(30, spec.widthMm - (parseFloat(spec.margin) || 0) * 2);

  async function save() {
    setError("");
    setMsg("");
    const check = normalizeTemplateConfig(cfg);
    if (!check.ok) return setError(check.errors.join(" | "));
    setBusy(true);
    const r = await apiFetch("/api/v1/invoices/template", { method: "POST", body: { config: check.config } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const v = r.data.version;
    setCurrent(v);
    setVersions((prev) => [{ version: v, active: true, createdAt: new Date().toISOString() }, ...prev.map((x) => ({ ...x, active: false }))]);
    setMsg(`ভার্সন ${toBnDigits(v)} সেভ হয়েছে। এখন থেকে নতুন ইনভয়েস এই ভার্সনে ছাপা হবে; পুরনো ইনভয়েস নিজের ভার্সনেই ছাপা হয়।`);
    router.refresh();
  }

  async function loadVersion(n) {
    setError("");
    const r = await apiFetch(`/api/v1/invoices/template?version=${n}`);
    if (!r.ok) return setError(r.error);
    setCfg(r.data.config);
    setMsg(`ভার্সন ${toBnDigits(n)} এডিটরে লোড হয়েছে (সেভ না করা পর্যন্ত কিছু বদলায়নি)।`);
  }

  const setPhone = (i, v) => set({ phones: cfg.phones.map((p, j) => (j === i ? v : p)) });

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,520px)_1fr]">
      <div className="flex flex-col gap-5">
        <section className={panel}>
          <h2 className="font-semibold">প্রিসেট</h2>
          <div className="flex flex-wrap gap-2">
            {PRESET_KEYS.map((k) => (
              <Button key={k} size="sm" variant={cfg.preset === k ? "solid" : "flat"} color={cfg.preset === k ? "primary" : "default"} onPress={() => setCfg((c) => applyPreset(c, k))}>
                {PRESET_LABELS[k]}
              </Button>
            ))}
          </div>
          <p className="text-xs text-default-500">প্রিসেট শুধু কাগজ, টেবিল স্টাইল, ফন্ট ও কিছু টগল বদলায়; আপনার লেখা ও লোগো অক্ষত থাকে।</p>
        </section>

        <section className={panel}>
          <h2 className="font-semibold">হেডার</h2>
          <label className="flex flex-col gap-1 text-sm"><span className="font-medium">লোগো</span>
            <select className={field} value={cfg.logo.mode} onChange={(e) => setIn("logo", { mode: e.target.value })}>
              <option value="theme">ক্লিনিকের লোগো (সেটিংস থেকে)</option>
              <option value="custom">নিজস্ব লোগো আপলোড</option>
              <option value="none">লোগো নেই</option>
            </select>
          </label>
          {cfg.logo.mode === "custom" ? <ImageField label="লোগো ছবি" value={cfg.logo.data} onChange={(d) => setIn("logo", { data: d })} hint="PNG/JPG/WebP, ২০০KB এর নিচে" /> : null}
          <Input label="ক্লিনিকের নাম (বাংলা)" value={cfg.clinicNameBn} onValueChange={(v) => set({ clinicNameBn: v })} description="ফাঁকা থাকলে সেটিংসের নাম" />
          <Input label="ক্লিনিকের নাম (ইংরেজি)" value={cfg.clinicNameEn} onValueChange={(v) => set({ clinicNameEn: v })} />
          <Input label="ট্যাগলাইন" value={cfg.tagline} onValueChange={(v) => set({ tagline: v })} />
          <Input label="ঠিকানা" value={cfg.address} onValueChange={(v) => set({ address: v })} description="ফাঁকা থাকলে সেটিংসের ঠিকানা" />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">মোবাইল/ফোন (সর্বোচ্চ ৪টি)</span>
            {cfg.phones.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input className={field} value={p} onChange={(e) => setPhone(i, e.target.value)} aria-label={`ফোন ${i + 1}`} />
                <button type="button" className="px-2 text-danger" aria-label="বাদ দিন" onClick={() => set({ phones: cfg.phones.filter((_, j) => j !== i) })}>×</button>
              </div>
            ))}
            {cfg.phones.length < 4 ? <button type="button" className="self-start text-sm text-primary hover:underline" onClick={() => set({ phones: [...cfg.phones, ""] })}>নম্বর যোগ করুন</button> : null}
            <p className="text-xs text-default-500">কোনো নম্বর না দিলে সেটিংসের ফোন নম্বর ব্যবহার হবে।</p>
          </div>
          <Input label="ইমেইল" value={cfg.email} onValueChange={(v) => set({ email: v })} />
          <Input label="রেজিস্ট্রেশন / BIN" value={cfg.registration} onValueChange={(v) => set({ registration: v })} />
          <Input label="হেডার লেখা" value={cfg.headerText} onValueChange={(v) => set({ headerText: v })} />
        </section>

        <section className={panel}>
          <h2 className="font-semibold">নিচের অংশ</h2>
          <Input label="ফুটার লেখা" value={cfg.footerText} onValueChange={(v) => set({ footerText: v })} />
          <label className="flex flex-col gap-1 text-sm"><span className="font-medium">নোট / শর্তাবলি</span>
            <textarea className={field} rows={3} value={cfg.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
          <Input label="ধন্যবাদ লেখা" value={cfg.thankYou} onValueChange={(v) => set({ thankYou: v })} />
        </section>

        <section className={panel}>
          <h2 className="font-semibold">কী কী দেখাবে</h2>
          <div className="grid gap-2 text-sm md:grid-cols-2">
            {SHOW_KEYS.map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" checked={!!cfg.show[k]} onChange={(e) => setIn("show", { [k]: e.target.checked })} />{SHOW_LABELS[k]}
              </label>
            ))}
          </div>
          <p className="text-xs text-default-500">কমিশনের তথ্য কোনো কপিতেই কখনো আসে না। QR কোড নতুন যোগ হওয়া; চালু করলে প্রিন্ট করে একটা স্ক্যানার/ফোন দিয়ে যাচাই করে নিন।</p>
        </section>

        <section className={panel}>
          <h2 className="font-semibold">লেবেলের নাম</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {LABEL_KEYS.map((k) => (
              <label key={k} className="flex flex-col gap-1 text-xs"><span className="text-default-500">{LABEL_DEFAULTS[k]}</span>
                <input className={field} value={cfg.labels[k]} onChange={(e) => setIn("labels", { [k]: e.target.value })} aria-label={`লেবেল: ${LABEL_DEFAULTS[k]}`} /></label>
            ))}
          </div>
          <p className="text-xs text-default-500">যেমন “ইনভয়েস” বদলে “মানি রিসিট” লিখুন।</p>
        </section>

        <section className={panel}>
          <h2 className="font-semibold">রং, ফন্ট, কাগজ</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">রং</span>
              <span className="flex items-center gap-2">
                <input type="color" value={cfg.style.primaryColor || clinic.theme?.primaryColor || "#0f766e"} onChange={(e) => setIn("style", { primaryColor: e.target.value })} aria-label="রং" />
                <button type="button" className="text-xs text-primary hover:underline" onClick={() => setIn("style", { primaryColor: "" })}>ক্লিনিকের রং</button>
              </span></label>
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">ফন্ট সাইজ ({toBnDigits(FONT_SIZE_MIN)}–{toBnDigits(FONT_SIZE_MAX)})</span>
              <input type="number" min={FONT_SIZE_MIN} max={FONT_SIZE_MAX} className={field} value={cfg.style.fontSize} onChange={(e) => setIn("style", { fontSize: Number(e.target.value) })} /></label>
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">টেবিল স্টাইল</span>
              <select className={field} value={cfg.style.tableStyle} onChange={(e) => setIn("style", { tableStyle: e.target.value })}>
                {TABLE_STYLES.map((t) => <option key={t} value={t}>{TABLE_STYLE_LABELS[t]}</option>)}
              </select></label>
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">কাগজ</span>
              <select className={field} value={cfg.paper} onChange={(e) => set({ paper: e.target.value })}>
                <option value="">ক্লিনিকের ডিফল্ট ({PAPER_LABELS[resolvePaper({}, clinic.settings?.printSize)]})</option>
                {PAPER_SIZES.map((p) => <option key={p} value={p}>{PAPER_LABELS[p]}</option>)}
              </select></label>
          </div>
        </section>

        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        {msg ? <p className="text-sm text-success-700">{msg}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button color="primary" onPress={save} isLoading={busy}>নতুন ভার্সন হিসেবে সেভ করুন</Button>
          <span className="text-sm text-default-500">চালু ভার্সন: {current ? toBnDigits(current) : "ডিফল্ট"}</span>
        </div>

        <section className={panel}>
          <h2 className="font-semibold">ভার্সন ইতিহাস</h2>
          {versions.length === 0 ? <p className="text-sm text-default-500">এখনো কোনো ভার্সন সেভ হয়নি (ডিফল্ট চলছে)।</p> : (
            <ul className="divide-y divide-default-100 text-sm">
              {versions.map((v) => (
                <li key={v.version} className="flex items-center justify-between gap-3 py-2">
                  <span>ভার্সন {toBnDigits(v.version)}{v.active ? <span className="ml-2 rounded bg-success-50 px-1.5 text-xs text-success-700">চালু</span> : null}
                    <span className="block text-xs text-default-500">{new Date(v.createdAt).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" })}</span></span>
                  <button type="button" className="text-primary hover:underline" onClick={() => loadVersion(v.version)}>এডিটরে লোড করুন</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* লাইভ প্রিভিউ */}
      <div className="flex flex-col gap-3 xl:sticky xl:top-6 xl:h-fit">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <h2 className="font-semibold">লাইভ প্রিভিউ (ডামি ডেটা)</h2>
          <Button size="sm" variant={copy === "customer" ? "solid" : "flat"} onPress={() => setCopy("customer")}>গ্রাহক কপি</Button>
          <Button size="sm" variant={copy === "office" ? "solid" : "flat"} onPress={() => setCopy("office")}>অফিস কপি</Button>
          <label className="flex items-center gap-1"><input type="checkbox" checked={dup} onChange={(e) => setDup(e.target.checked)} />ডুপ্লিকেট</label>
        </div>
        <div className="overflow-auto rounded-medium border border-default-200 bg-default-100 p-4">
          <div style={{ width: `${contentMm}mm`, maxWidth: "none", background: "#fff", padding: "6mm", margin: "0 auto", boxSizing: "content-box" }}>
            <InvoicePaper view={view} />
          </div>
        </div>
        <p className="text-xs text-default-500">কাগজ: {PAPER_LABELS[paper]}। আসল ছাপায় কপির সাজানো বিলিং নীতির সেটিং অনুযায়ী।</p>
      </div>
    </div>
  );
}
