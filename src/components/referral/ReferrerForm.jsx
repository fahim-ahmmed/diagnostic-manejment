"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa, paisaToTakaString } from "@/lib/money.js";

const field = "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
const TYPES = [
  { value: "doctor", label: "ডাক্তার" },
  { value: "agent", label: "এজেন্ট" },
  { value: "pro", label: "PRO" },
];

/**
 * referrer: এডিটে বিদ্যমান ডক (id সহ)। doctors: [{id,name}], tests: [{id,code,name,category}], categories: [string]
 */
export default function ReferrerForm({ referrer = null, doctors = [], tests = [], categories = [] }) {
  const router = useRouter();
  const isEdit = !!referrer;
  const rule = referrer?.commissionRule ?? {};

  const labelOf = useMemo(() => Object.fromEntries(tests.map((t) => [t.id, `${t.code} — ${t.name}`])), [tests]);
  const idOfLabel = useMemo(() => Object.fromEntries(tests.map((t) => [`${t.code} — ${t.name}`, t.id])), [tests]);

  const [name, setName] = useState(referrer?.name ?? "");
  const [phone, setPhone] = useState(referrer?.phone ?? "");
  const [type, setType] = useState(referrer?.type ?? "agent");
  const [doctorId, setDoctorId] = useState(referrer?.doctorId ?? "");
  const [active, setActive] = useState(referrer?.active ?? true);
  const [note, setNote] = useState(referrer?.note ?? "");

  const [defaultPercent, setDefaultPercent] = useState(String(rule.defaultPercent ?? 0));
  const [byCategory, setByCategory] = useState((rule.byCategory ?? []).map((x) => ({ category: x.category, percent: String(x.percent) })));
  const [byTest, setByTest] = useState((rule.byTest ?? []).map((x) => ({ label: labelOf[x.testId] ?? x.testId, percent: String(x.percent) })));
  const [flat, setFlat] = useState((rule.flat ?? []).map((x) => ({ label: labelOf[x.testId] ?? x.testId, amount: paisaToTakaString(x.amount) })));

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const upd = (setter) => (i, patch) => setter((l) => l.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const del = (setter) => (i) => setter((l) => l.filter((_, idx) => idx !== i));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const num = (s) => (String(s).trim() === "" ? NaN : Number(s));

    const dp = num(defaultPercent);
    if (!Number.isFinite(dp)) return setError("ডিফল্ট শতাংশ সংখ্যা হতে হবে");

    const cat = [];
    for (const r of byCategory) {
      const p = num(r.percent);
      if (!r.category.trim() || !Number.isFinite(p)) return setError("ক্যাটাগরি রুলে ক্যাটাগরি ও শতাংশ দিন");
      cat.push({ category: r.category.trim(), percent: p });
    }
    const tst = [];
    for (const r of byTest) {
      const id = idOfLabel[r.label];
      const p = num(r.percent);
      if (!id) return setError(`টেস্ট পাওয়া যায়নি: "${r.label}" (তালিকা থেকে বাছুন)`);
      if (!Number.isFinite(p)) return setError("টেস্ট রুলে শতাংশ দিন");
      tst.push({ testId: id, percent: p });
    }
    const fl = [];
    for (const r of flat) {
      const id = idOfLabel[r.label];
      const a = takaToPaisa(r.amount);
      if (!id) return setError(`টেস্ট পাওয়া যায়নি: "${r.label}" (তালিকা থেকে বাছুন)`);
      if (a === null) return setError("ফ্ল্যাট টাকার অঙ্ক ঠিক নয় (যেমন 100 বা 100.50)");
      fl.push({ testId: id, amount: a });
    }

    const payload = {
      name, phone, type, active, note,
      doctorId: type === "doctor" && doctorId ? doctorId : null,
      commissionRule: { defaultPercent: dp, byCategory: cat, byTest: tst, flat: fl },
    };
    setLoading(true);
    const r = await apiFetch(isEdit ? `/api/v1/referrers/${referrer.id}` : "/api/v1/referrers", { method: isEdit ? "PATCH" : "POST", body: payload });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    router.push("/dashboard/referral/referrers");
    router.refresh();
  }

  const rowBtn = "pb-2 text-sm text-danger";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="text-base font-semibold md:col-span-2">রেফারারের তথ্য</h2>
        <Input label="নাম" value={name} onValueChange={setName} isRequired />
        <Input label="ফোন" value={phone} onValueChange={setPhone} />
        <label className="flex flex-col gap-1 text-sm">
          ধরন
          <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        {type === "doctor" ? (
          <label className="flex flex-col gap-1 text-sm">
            ডাক্তার তালিকার সাথে লিঙ্ক (ঐচ্ছিক)
            <select className={field} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">— লিঙ্ক নেই —</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <span className="text-xs text-default-500">লিঙ্ক থাকলে ডিসকাউন্টের ডাক্তার-অংশ এই রেফারারের কমিশন থেকে কাটা যায়।</span>
          </label>
        ) : <div />}
        <Input label="নোট" value={note} onValueChange={setNote} className="md:col-span-2" />
        <Switch isSelected={active} onValueChange={setActive}>সক্রিয় (নতুন ইনভয়েসে বাছা যাবে)</Switch>
      </section>

      <section className="flex flex-col gap-5 rounded-medium border border-default-200 bg-white p-5">
        <div>
          <h2 className="text-base font-semibold">কমিশন রুল</h2>
          <p className="text-xs text-default-500">
            অগ্রাধিকার: টেস্ট ফ্ল্যাট → টেস্ট % → ক্যাটাগরি % → ডিফল্ট %। স্পষ্ট ০% দিলে ডিফল্ট খাটবে না।
            প্যাকেজ/ভিজিট/সার্ভিস আইটেমের ক্যাটাগরি যথাক্রমে “প্যাকেজ”, “ভিজিট”, “সার্ভিস”।
          </p>
        </div>

        <Input label="ডিফল্ট কমিশন (%)" value={defaultPercent} onValueChange={setDefaultPercent} inputMode="decimal" className="max-w-xs" />

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">ক্যাটাগরি অনুযায়ী (%)</h3>
            <Button type="button" size="sm" variant="flat" onPress={() => setByCategory((l) => [...l, { category: "", percent: "" }])}>যোগ করুন</Button>
          </div>
          <datalist id="cat-dl">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          {byCategory.map((r, i) => (
            <div key={i} className="mb-2 grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
              <input list="cat-dl" className={field} placeholder="ক্যাটাগরি" value={r.category} onChange={(e) => upd(setByCategory)(i, { category: e.target.value })} />
              <input className={field} placeholder="%" inputMode="decimal" value={r.percent} onChange={(e) => upd(setByCategory)(i, { percent: e.target.value })} />
              <button type="button" className={rowBtn} onClick={() => del(setByCategory)(i)}>বাদ দিন</button>
            </div>
          ))}
        </div>

        <datalist id="test-dl">{tests.map((t) => <option key={t.id} value={`${t.code} — ${t.name}`} />)}</datalist>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">টেস্ট অনুযায়ী (%)</h3>
            <Button type="button" size="sm" variant="flat" onPress={() => setByTest((l) => [...l, { label: "", percent: "" }])}>যোগ করুন</Button>
          </div>
          {byTest.map((r, i) => (
            <div key={i} className="mb-2 grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
              <input list="test-dl" className={field} placeholder="টেস্ট (কোড বা নাম লিখুন)" value={r.label} onChange={(e) => upd(setByTest)(i, { label: e.target.value })} />
              <input className={field} placeholder="%" inputMode="decimal" value={r.percent} onChange={(e) => upd(setByTest)(i, { percent: e.target.value })} />
              <button type="button" className={rowBtn} onClick={() => del(setByTest)(i)}>বাদ দিন</button>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">টেস্ট অনুযায়ী ফ্ল্যাট (টাকা, প্রতি পিস)</h3>
            <Button type="button" size="sm" variant="flat" onPress={() => setFlat((l) => [...l, { label: "", amount: "" }])}>যোগ করুন</Button>
          </div>
          {flat.map((r, i) => (
            <div key={i} className="mb-2 grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
              <input list="test-dl" className={field} placeholder="টেস্ট" value={r.label} onChange={(e) => upd(setFlat)(i, { label: e.target.value })} />
              <input className={field} placeholder="টাকা" inputMode="decimal" value={r.amount} onChange={(e) => upd(setFlat)(i, { amount: e.target.value })} />
              <button type="button" className={rowBtn} onClick={() => del(setFlat)(i)}>বাদ দিন</button>
            </div>
          ))}
        </div>
        {isEdit ? <p className="text-xs text-default-500">রুল বদলালে আগের তৈরি কমিশন বদলায় না; শুধু নতুন ইনভয়েসে খাটবে।</p> : null}
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>{isEdit ? "সংরক্ষণ" : "রেফারার যোগ করুন"}</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/referral/referrers")}>বাতিল</Button>
      </div>
    </form>
  );
}
