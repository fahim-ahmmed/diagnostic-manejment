"use client";
import { useState } from "react";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { countSmsSegments } from "@/lib/sms/segments.js";
import {
  PLACEHOLDER_HELP, TEMPLATE_AVAILABLE, TEMPLATE_KEYS, TEMPLATE_LABELS, renderTemplate, validateTemplateText,
} from "@/lib/sms/render.js";
import { PROVIDER_LABELS, PROVIDER_NAMES } from "@/lib/sms/settings.js";
import { toBnDigits } from "@/lib/money.js";

const SAMPLE = {
  patientName: "রহিম উদ্দিন",
  serialNo: "১২",
  doctorName: "ডা. ফারহানা",
  date: "০৬/১২/২০২৬",
  invoiceNo: "INV-2026-000123",
  due: "৳ ৫০০",
};

export default function SmsSettingsForm({ initial }) {
  const [provider, setProvider] = useState(initial.provider);
  const [senderId, setSenderId] = useState(initial.senderId || "");
  const [secret, setSecret] = useState("");
  const [clearSecret, setClearSecret] = useState(false);
  const [hasSecret, setHasSecret] = useState(initial.hasSecret);
  const [templates, setTemplates] = useState(initial.templates);

  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  const setTpl = (key, patch) => setTemplates((t) => ({ ...t, [key]: { ...t[key], ...patch } }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    for (const key of TEMPLATE_KEYS) {
      const v = validateTemplateText(templates[key].text);
      if (!v.ok) {
        setError(`${TEMPLATE_LABELS[key]}: ${v.message}`);
        return;
      }
    }
    const body = { provider, senderId, templates };
    if (clearSecret) body.clearSecret = true;
    else if (secret.trim()) body.secret = secret.trim();

    setLoading(true);
    const r = await apiFetch("/api/v1/settings/sms", { method: "PATCH", body });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaved(true);
    setHasSecret(r.data.settings.hasSecret);
    setSecret("");
    setClearSecret(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
        <h2 className="text-base font-semibold">গেটওয়ে</h2>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">প্রোভাইডার</span>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm"
          >
            {PROVIDER_NAMES.map((p) => <option key={p} value={p}>{PROVIDER_LABELS[p]}</option>)}
          </select>
        </label>
        {provider !== "console" ? (
          <>
            <Input label="Sender ID" value={senderId} onValueChange={setSenderId} description="গেটওয়ে থেকে পাওয়া অনুমোদিত Sender ID (Greenweb এ লাগে না)" />
            <Input
              type="password"
              label="API key / token"
              value={secret}
              onValueChange={(v) => { setSecret(v); if (v) setClearSecret(false); }}
              autoComplete="off"
              description={hasSecret ? "একটা key সেট করা আছে। বদলাতে নতুন মান লিখুন, নইলে ফাঁকা রাখুন।" : "ফাঁকা রাখলে সার্ভারের SMS_API_KEY env ব্যবহার হবে।"}
            />
            {hasSecret ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={clearSecret} onChange={(e) => { setClearSecret(e.target.checked); if (e.target.checked) setSecret(""); }} />
                সেভ করা key মুছে দিন
              </label>
            ) : null}
            <p className="text-xs text-warning-700">
              গেটওয়ে অ্যাডাপ্টার ডকুমেন্টেশন দেখে লেখা, আসল API তে এখনো পরীক্ষা হয়নি। চালু করার আগে নিজের নম্বরে একটা SMS পাঠিয়ে দেখে নিন।
            </p>
          </>
        ) : (
          <p className="text-xs text-default-500">Console মোডে SMS আসলে যায় না, শুধু সার্ভারের লগে দেখায় (ক্রেডিট ঠিকই কাটে)।</p>
        )}
      </section>

      {TEMPLATE_KEYS.map((key) => {
        const t = templates[key];
        const preview = renderTemplate(t.text, SAMPLE);
        const seg = countSmsSegments(preview);
        const check = validateTemplateText(t.text);
        return (
          <section key={key} className="flex flex-col gap-3 rounded-medium border border-default-200 bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{TEMPLATE_LABELS[key]}</h2>
              <Switch isSelected={t.enabled} onValueChange={(v) => setTpl(key, { enabled: v })} size="sm">
                {t.enabled ? "চালু" : "বন্ধ"}
              </Switch>
            </div>
            <textarea
              value={t.text}
              onChange={(e) => setTpl(key, { text: e.target.value })}
              rows={3}
              maxLength={640}
              aria-label={TEMPLATE_LABELS[key]}
              className="w-full rounded-medium border border-default-200 px-3 py-2 text-sm outline-none focus:border-primary"
            />
            <p className="text-xs text-default-500">
              ব্যবহারযোগ্য: {TEMPLATE_AVAILABLE[key].map((p) => `{${p}} (${PLACEHOLDER_HELP[p]})`).join(", ")}
            </p>
            {!check.ok ? <p role="alert" className="text-xs text-danger-600">{check.message}</p> : null}
            <div className="rounded-medium bg-default-50 p-3 text-sm">
              <p className="mb-1 text-xs text-default-500">নমুনা প্রিভিউ</p>
              <p>{preview}</p>
              <p className="mt-2 text-xs text-default-500">
                {seg.encoding === "UNICODE" ? "ইউনিকোড (বাংলা)" : "GSM"} · {toBnDigits(seg.length)} ইউনিট · {toBnDigits(seg.segments)} সেগমেন্ট = প্রতি SMS এ {toBnDigits(seg.segments)} ক্রেডিট
              </p>
            </div>
          </section>
        );
      })}

      {error ? <p role="alert" className="text-sm text-danger-600">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-success-700">সেভ হয়েছে</p> : null}
      <div>
        <Button type="submit" color="primary" isLoading={loading}>সেভ করুন</Button>
      </div>
    </form>
  );
}
