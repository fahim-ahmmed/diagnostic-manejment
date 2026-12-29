"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { validateParameters } from "@/lib/lab/template-validate.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-primary";

const blank = () => ({
  key: "", name: "", unit: "", type: "number", optional: false, optionsText: "",
  refRanges: [], criticalLow: "", criticalHigh: "", plausibleMin: "", plausibleMax: "",
});
const blankRange = () => ({ gender: "any", minAgeYears: "", maxAgeYears: "", low: "", high: "", text: "" });

const toNum = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
const fromNum = (v) => (v === null || v === undefined ? "" : String(v));

function toForm(p) {
  return {
    key: p.key, name: p.name, unit: p.unit || "", type: p.type, optional: !!p.optional,
    optionsText: (p.options || []).join(", "),
    refRanges: (p.refRanges || []).map((r) => ({
      gender: r.gender || "any", minAgeYears: fromNum(r.minAgeYears), maxAgeYears: fromNum(r.maxAgeYears),
      low: fromNum(r.low), high: fromNum(r.high), text: r.text || "",
    })),
    criticalLow: fromNum(p.criticalLow), criticalHigh: fromNum(p.criticalHigh),
    plausibleMin: fromNum(p.plausibleMin), plausibleMax: fromNum(p.plausibleMax),
  };
}

function toPayload(p) {
  return {
    key: p.key.trim(),
    name: p.name.trim(),
    unit: p.unit.trim(),
    type: p.type,
    optional: p.optional,
    options: p.type === "select" ? p.optionsText.split(",").map((s) => s.trim()).filter(Boolean) : [],
    refRanges:
      p.type === "number"
        ? p.refRanges.map((r) => ({
            gender: r.gender,
            minAgeYears: toNum(r.minAgeYears),
            maxAgeYears: toNum(r.maxAgeYears),
            low: toNum(r.low),
            high: toNum(r.high),
            text: r.text.trim() || undefined,
          }))
        : [],
    criticalLow: p.type === "number" ? toNum(p.criticalLow) : null,
    criticalHigh: p.type === "number" ? toNum(p.criticalHigh) : null,
    plausibleMin: p.type === "number" ? toNum(p.plausibleMin) : null,
    plausibleMax: p.type === "number" ? toNum(p.plausibleMax) : null,
  };
}

function slug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28);
}

export default function TestTemplateForm({ test, template }) {
  const router = useRouter();
  const [params, setParams] = useState(template?.parameters?.length ? template.parameters.map(toForm) : [blank()]);
  const [note, setNote] = useState(template?.note || "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  const upd = (i, patch) => setParams((l) => l.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  const updRange = (i, j, patch) =>
    setParams((l) => l.map((p, idx) => (idx === i ? { ...p, refRanges: p.refRanges.map((r, k) => (k === j ? { ...r, ...patch } : r)) } : p)));
  const move = (i, d) =>
    setParams((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const payload = params.map(toPayload);
    const problems = validateParameters(payload);
    if (problems.length) {
      setError(problems.join(" | "));
      return;
    }
    setLoading(true);
    const r = await apiFetch(`/api/v1/lab/templates/${test.id}`, { method: "PUT", body: { parameters: payload, note } });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      {params.map((p, i) => (
        <section key={i} className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">প্যারামিটার {i + 1}</h2>
            <div className="flex gap-3 text-sm">
              <button type="button" className="text-default-600 hover:text-primary" onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="text-default-600 hover:text-primary" onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="text-danger" onClick={() => setParams((l) => l.filter((_, idx) => idx !== i))}>মুছুন</button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <Input
              label="নাম"
              value={p.name}
              onValueChange={(v) => upd(i, { name: v, key: p.key || slug(v) })}
              isRequired
            />
            <Input label="key (ইংরেজি)" value={p.key} onValueChange={(v) => upd(i, { key: v.toLowerCase() })} description="যেমন hb" isRequired />
            <Input label="একক" value={p.unit} onValueChange={(v) => upd(i, { unit: v })} description="যেমন g/dL" />
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">ধরন</span>
              <select className={field} value={p.type} onChange={(e) => upd(i, { type: e.target.value })}>
                <option value="number">সংখ্যা</option>
                <option value="text">লেখা</option>
                <option value="select">তালিকা থেকে বাছা</option>
              </select>
            </label>
          </div>

          <Switch isSelected={p.optional} onValueChange={(v) => upd(i, { optional: v })}>ঐচ্ছিক (ফাঁকা রেখে জমা দেওয়া যাবে)</Switch>

          {p.type === "select" ? (
            <Input label="অপশন (কমা দিয়ে)" value={p.optionsText} onValueChange={(v) => upd(i, { optionsText: v })} description="যেমন Positive, Negative" />
          ) : null}

          {p.type === "number" ? (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-medium">রেফারেন্স রেঞ্জ (বয়স/লিঙ্গ অনুযায়ী)</h3>
                  <Button type="button" size="sm" variant="flat" onPress={() => upd(i, { refRanges: [...p.refRanges, blankRange()] })}>রেঞ্জ যোগ</Button>
                </div>
                {p.refRanges.length === 0 ? <p className="text-sm text-default-500">রেঞ্জ না দিলে ফ্ল্যাগ (H/L) আসবে না।</p> : null}
                <div className="flex flex-col gap-2">
                  {p.refRanges.map((r, j) => (
                    <div key={j} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_1fr_1fr_1.5fr_auto]">
                      <label className="flex flex-col gap-1 text-xs text-default-600">লিঙ্গ
                        <select className={field} value={r.gender} onChange={(e) => updRange(i, j, { gender: e.target.value })}>
                          <option value="any">সবাই</option>
                          <option value="male">পুরুষ</option>
                          <option value="female">মহিলা</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-default-600">বয়স থেকে (বছর)
                        <input className={field} inputMode="decimal" value={r.minAgeYears} onChange={(e) => updRange(i, j, { minAgeYears: e.target.value })} />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-default-600">বয়স পর্যন্ত (বাদ)
                        <input className={field} inputMode="decimal" value={r.maxAgeYears} onChange={(e) => updRange(i, j, { maxAgeYears: e.target.value })} />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-default-600">সর্বনিম্ন
                        <input className={field} inputMode="decimal" value={r.low} onChange={(e) => updRange(i, j, { low: e.target.value })} />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-default-600">সর্বোচ্চ
                        <input className={field} inputMode="decimal" value={r.high} onChange={(e) => updRange(i, j, { high: e.target.value })} />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-default-600">লেখা (ঐচ্ছিক)
                        <input className={field} value={r.text} onChange={(e) => updRange(i, j, { text: e.target.value })} placeholder="যেমন < 5.7" />
                      </label>
                      <button type="button" className="pb-2 text-sm text-danger" onClick={() => upd(i, { refRanges: p.refRanges.filter((_, k) => k !== j) })}>বাদ</button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-default-500">বয়সের সীমায় “থেকে” অন্তর্ভুক্ত, “পর্যন্ত” বাদ (০–১২ ও ১২–১৮ মিলে না)। শিশুর মাস/দিনের বয়স নিজে বছরে রূপান্তরিত হয়।</p>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <Input label="ক্রিটিক্যাল নিম্ন (≤)" value={p.criticalLow} onValueChange={(v) => upd(i, { criticalLow: v })} inputMode="decimal" />
                <Input label="ক্রিটিক্যাল উচ্চ (≥)" value={p.criticalHigh} onValueChange={(v) => upd(i, { criticalHigh: v })} inputMode="decimal" />
                <Input label="সম্ভাব্য সর্বনিম্ন" value={p.plausibleMin} onValueChange={(v) => upd(i, { plausibleMin: v })} inputMode="decimal" description="এর নিচে হলে সতর্কতা" />
                <Input label="সম্ভাব্য সর্বোচ্চ" value={p.plausibleMax} onValueChange={(v) => upd(i, { plausibleMax: v })} inputMode="decimal" description="এর ওপরে হলে সতর্কতা" />
              </div>
            </>
          ) : null}
        </section>
      ))}

      <div>
        <Button type="button" variant="flat" onPress={() => setParams((l) => [...l, blank()])}>প্যারামিটার যোগ করুন</Button>
      </div>

      <Input label="টেমপ্লেট নোট (ঐচ্ছিক, পদ্ধতি/মন্তব্য)" value={note} onValueChange={setNote} />

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-success">সেভ হয়েছে। নতুন ফলাফল এন্ট্রিতে এটাই ব্যবহার হবে; আগের অনুমোদিত রিপোর্ট বদলাবে না।</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>টেমপ্লেট সেভ করুন</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/lab/templates")}>তালিকায় ফিরুন</Button>
      </div>
    </form>
  );
}
