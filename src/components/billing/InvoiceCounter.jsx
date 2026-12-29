"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatAge } from "@/lib/patients/age.js";
import { formatBDT, fromBnDigits, paisaToTakaString, takaToPaisa, toBnDigits } from "@/lib/money.js";
import { calcInvoice, isValidPercent } from "@/lib/billing/calc.js";
import { checkDiscountPolicy } from "@/lib/billing/policy.js";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/billing/constants.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
const panel = "rounded-medium border border-default-200 bg-white p-5";
const EMPTY_NEW = { name: "", age: "", ageUnit: "year", gender: "", phone: "" };

let keySeq = 0;
const nextKey = () => `k${++keySeq}`;

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `inv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * props:
 *  doctors: [{ id, name, visitFee }]  (সক্রিয়)
 *  taxPercent, role, canDiscount, canPay, canPrint, canCreatePatient
 *  settings: সংশোধিত বিলিং সেটিংস (সীমা দেখানোর জন্য; চূড়ান্ত যাচাই সার্ভারে)
 *  prefill: { patient, appointmentId, visit: { doctorId, doctorName, fee } | null, warning }
 */
export default function InvoiceCounter({
  doctors,
  taxPercent,
  role,
  canDiscount,
  canPay,
  canPrint,
  canCreatePatient,
  settings,
  prefill,
}) {
  const router = useRouter();
  const idemKey = useRef(newIdempotencyKey());

  // রোগী
  const [patient, setPatient] = useState(prefill?.patient ?? null);
  const [mode, setMode] = useState("search");
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [newPatient, setNewPatient] = useState(EMPTY_NEW);
  const [creating, setCreating] = useState(false);

  // আইটেম
  const [items, setItems] = useState(() =>
    prefill?.visit
      ? [{ key: nextKey(), type: "visit", refId: prefill.visit.doctorId, name: `ডাক্তার ভিজিট (${prefill.visit.doctorName})`, unitPrice: prefill.visit.fee, qty: 1 }]
      : []
  );
  const [itemQ, setItemQ] = useState("");
  const [found, setFound] = useState({ tests: [], packages: [] });
  const [visitDoctor, setVisitDoctor] = useState("");

  // ডিসকাউন্ট, রেফারার, জমা
  const [discountStr, setDiscountStr] = useState("");
  const [discountDoctorId, setDiscountDoctorId] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [referrers, setReferrers] = useState(null); // null = পিকার লুকানো
  const [referrerId, setReferrerId] = useState("");
  const [payLines, setPayLines] = useState([]);
  const [note, setNote] = useState("");

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // রোগী খোঁজা
  useEffect(() => {
    if (mode !== "search" || patient || q.trim().length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      const r = await apiFetch(`/api/v1/patients?q=${encodeURIComponent(q.trim())}&limit=8`);
      if (alive) setResults(r.ok ? r.data.patients : []);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, mode, patient]);

  // টেস্ট/প্যাকেজ খোঁজা
  useEffect(() => {
    if (!itemQ.trim()) {
      setFound({ tests: [], packages: [] });
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      const r = await apiFetch(`/api/v1/invoices/catalog?q=${encodeURIComponent(itemQ.trim())}`);
      if (alive) setFound(r.ok ? { tests: r.data.tests, packages: r.data.packages } : { tests: [], packages: [] });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [itemQ]);

  // রেফারার তালিকা: 403/404 (মডিউল বন্ধ/অনুমতি নেই) হলে পিকার দেখানো হয় না
  useEffect(() => {
    let alive = true;
    (async () => {
      const r = await apiFetch("/api/v1/referrers?active=1");
      if (alive && r.ok && Array.isArray(r.data?.referrers)) setReferrers(r.data.referrers);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // হিসাব
  const percentNum = discountStr.trim() === "" ? 0 : Number(fromBnDigits(discountStr.trim()));
  const percentValid = discountStr.trim() === "" || isValidPercent(percentNum);
  const calc = useMemo(() => {
    try {
      return calcInvoice({
        items: items.map((i) => ({ unitPrice: i.unitPrice, qty: i.qty })),
        discountPercent: percentValid ? percentNum : 0,
        taxPercent,
      });
    } catch {
      return null;
    }
  }, [items, percentNum, percentValid, taxPercent]);

  const policy = useMemo(
    () =>
      checkDiscountPolicy({
        percent: percentValid ? percentNum : -1,
        role,
        canDiscount,
        discountDoctorId: discountDoctorId || undefined,
        settings,
      }),
    [percentNum, percentValid, role, canDiscount, discountDoctorId, settings]
  );

  const paySum = payLines.reduce((s, l) => s + (takaToPaisa(l.amount === "" ? "0" : l.amount) ?? 0), 0);
  const payInvalid = payLines.some((l) => l.amount !== "" && takaToPaisa(l.amount) === null);
  const total = calc?.total ?? 0;
  const remaining = total - paySum;

  function addItem(item) {
    setItems((prev) => {
      if (prev.some((p) => p.type === item.type && p.refId === item.refId && item.type !== "service")) return prev; // একই আইটেম দুবার নয়
      return [...prev, { key: nextKey(), qty: 1, ...item }];
    });
    setItemQ("");
  }

  function addVisit() {
    const d = doctors.find((x) => x.id === visitDoctor);
    if (!d) return;
    addItem({ type: "visit", refId: d.id, name: `ডাক্তার ভিজিট (${d.name})`, unitPrice: d.visitFee || 0 });
    setVisitDoctor("");
  }

  async function quickCreate() {
    setError("");
    const age = Number(fromBnDigits(newPatient.age));
    if (!newPatient.name.trim() || !Number.isInteger(age) || !newPatient.gender) {
      setError("নাম, বয়স ও লিঙ্গ দিন");
      return;
    }
    setCreating(true);
    const r = await apiFetch("/api/v1/patients", {
      method: "POST",
      body: { name: newPatient.name, age, ageUnit: newPatient.ageUnit, gender: newPatient.gender, phone: newPatient.phone },
    });
    setCreating(false);
    if (!r.ok) return setError(r.error);
    setPatient(r.data.patient);
    setMode("search");
    setNewPatient(EMPTY_NEW);
  }

  function setPay(key, patch) {
    setPayLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function addPayLine(amountPaisa) {
    setPayLines((prev) => [
      ...prev,
      { key: nextKey(), method: "cash", amount: amountPaisa > 0 ? paisaToTakaString(amountPaisa) : "", txnRef: "" },
    ]);
  }

  async function save() {
    setError("");
    if (!patient) return setError("রোগী বাছুন");
    if (!items.length) return setError("কমপক্ষে একটি টেস্ট/প্যাকেজ/ভিজিট যোগ করুন");
    if (!calc) return setError("হিসাবে সমস্যা, আইটেম ও ডিসকাউন্ট দেখুন");
    if (!policy.ok) return setError(policy.message);
    if (payInvalid) return setError("টাকার ঘরে সঠিক সংখ্যা দিন");
    if (paySum > total) return setError(`মোট বিল ${formatBDT(total)}, এর বেশি জমা নেওয়া যাবে না`);

    const body = {
      patientId: patient.id,
      items: items.map((i) => ({ type: i.type, refId: i.refId })),
      idempotencyKey: idemKey.current,
    };
    if (prefill?.appointmentId) body.appointmentId = prefill.appointmentId;
    if (percentNum > 0) {
      body.discountPercent = percentNum;
      if (discountDoctorId) body.discountDoctorId = discountDoctorId;
      if (discountReason.trim()) body.discountReason = discountReason.trim();
    }
    if (referrerId) body.referrerId = referrerId;
    const lines = payLines
      .map((l) => ({ amount: takaToPaisa(l.amount === "" ? "0" : l.amount), method: l.method, txnRef: l.txnRef.trim() || undefined }))
      .filter((l) => l.amount > 0);
    if (lines.length) body.payments = lines;
    if (note.trim()) body.note = note.trim();

    setSaving(true);
    const r = await apiFetch("/api/v1/invoices", { method: "POST", body });
    if (!r.ok) {
      setSaving(false);
      // সার্ভার উত্তর দিয়েছে (status আছে) মানে কিছু তৈরি হয়নি, নতুন চাবি নেওয়া নিরাপদ; নেটওয়ার্ক ত্রুটিতে একই চাবি রাখি
      if (r.status) idemKey.current = newIdempotencyKey();
      return setError(r.error);
    }
    const id = r.data.invoice.id;
    router.push(canPrint ? `/dashboard/billing/${id}/print?auto=1` : `/dashboard/billing/${id}`);
    router.refresh();
  }

  const limitText = canDiscount
    ? `আপনার সীমা ${toBnDigits(Math.min(settings.maxDiscountPercent, settings.maxPercentByRole?.[role] ?? 0))}%`
    : "ডিসকাউন্ট দেওয়ার অনুমতি নেই";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-6">
        {prefill?.warning ? <p role="alert" className="rounded-medium bg-warning-50 p-3 text-sm text-warning-800">{prefill.warning}</p> : null}

        {/* রোগী */}
        <section className={panel}>
          <h2 className="mb-3 font-semibold">রোগী</h2>
          {patient ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{patient.name} <span className="font-mono text-xs text-default-500">{patient.patientNo}</span></p>
                <p className="text-sm text-default-500">
                  {formatAge(patient.age, patient.ageUnit)}{patient.phone ? ` · ${patient.phone}` : ""}
                </p>
              </div>
              {!prefill?.patient ? <Button size="sm" variant="flat" onPress={() => setPatient(null)}>বদলান</Button> : null}
            </div>
          ) : mode === "search" ? (
            <div className="flex flex-col gap-2">
              <input className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="নাম, মোবাইল বা রোগী নম্বর দিয়ে খুঁজুন" aria-label="রোগী খুঁজুন" />
              {results.length ? (
                <ul className="divide-y divide-default-100 rounded-medium border border-default-200">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-default-50" onClick={() => { setPatient(p); setQ(""); }}>
                        <span>{p.name} <span className="text-default-500">{formatAge(p.age, p.ageUnit)}</span></span>
                        <span className="font-mono text-xs text-default-500">{p.patientNo} {p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : q.trim().length >= 2 ? <p className="text-sm text-default-500">কাউকে পাওয়া যায়নি।</p> : null}
              {canCreatePatient ? (
                <button type="button" className="self-start text-sm text-primary hover:underline" onClick={() => setMode("new")}>নতুন রোগী যোগ করুন</button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <Input label="নাম" value={newPatient.name} onValueChange={(v) => setNewPatient((s) => ({ ...s, name: v }))} isRequired />
              <Input label="মোবাইল" value={newPatient.phone} onValueChange={(v) => setNewPatient((s) => ({ ...s, phone: v }))} inputMode="tel" />
              <div className="flex gap-2">
                <Input label="বয়স" value={newPatient.age} onValueChange={(v) => setNewPatient((s) => ({ ...s, age: v }))} inputMode="numeric" isRequired />
                <select aria-label="বয়সের একক" className={`${field} w-28`} value={newPatient.ageUnit} onChange={(e) => setNewPatient((s) => ({ ...s, ageUnit: e.target.value }))}>
                  <option value="year">বছর</option>
                  <option value="month">মাস</option>
                  <option value="day">দিন</option>
                </select>
              </div>
              <select aria-label="লিঙ্গ" className={field} value={newPatient.gender} onChange={(e) => setNewPatient((s) => ({ ...s, gender: e.target.value }))}>
                <option value="">লিঙ্গ বাছুন</option>
                <option value="male">পুরুষ</option>
                <option value="female">মহিলা</option>
                <option value="other">অন্যান্য</option>
              </select>
              <div className="flex gap-2 md:col-span-2">
                <Button color="primary" size="sm" onPress={quickCreate} isLoading={creating}>রোগী সেভ করুন</Button>
                <Button size="sm" variant="flat" onPress={() => setMode("search")}>খোঁজায় ফিরুন</Button>
              </div>
            </div>
          )}
        </section>

        {/* আইটেম */}
        <section className={panel}>
          <h2 className="mb-3 font-semibold">টেস্ট / প্যাকেজ / ভিজিট</h2>
          <input className={field} value={itemQ} onChange={(e) => setItemQ(e.target.value)} placeholder="টেস্ট বা প্যাকেজের নাম/কোড লিখুন" aria-label="টেস্ট খুঁজুন" />
          {found.tests.length || found.packages.length ? (
            <ul className="mt-2 max-h-64 divide-y divide-default-100 overflow-auto rounded-medium border border-default-200">
              {found.packages.map((p) => (
                <li key={`p${p.id}`}>
                  <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-default-50" onClick={() => addItem({ type: "package", refId: p.id, name: p.name, unitPrice: p.price })}>
                    <span>{p.name} <span className="rounded bg-primary-50 px-1.5 text-xs text-primary">প্যাকেজ · {toBnDigits(p.testCount)}টি টেস্ট</span></span>
                    <span>{formatBDT(p.price)}</span>
                  </button>
                </li>
              ))}
              {found.tests.map((t) => (
                <li key={`t${t.id}`}>
                  <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-default-50" onClick={() => addItem({ type: "test", refId: t.id, name: t.name, code: t.code, unitPrice: t.price })}>
                    <span><span className="font-mono text-xs text-default-500">{t.code}</span> {t.name}</span>
                    <span>{formatBDT(t.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : itemQ.trim() ? <p className="mt-2 text-sm text-default-500">সক্রিয় কোনো টেস্ট/প্যাকেজ পাওয়া যায়নি।</p> : null}

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <select aria-label="ডাক্তার" className={`${field} max-w-xs`} value={visitDoctor} onChange={(e) => setVisitDoctor(e.target.value)}>
              <option value="">ডাক্তার ভিজিট যোগ করুন…</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} ({formatBDT(d.visitFee || 0)})</option>)}
            </select>
            <Button size="sm" variant="flat" onPress={addVisit} isDisabled={!visitDoctor}>যোগ করুন</Button>
          </div>

          {items.length ? (
            <div className="mt-4 overflow-x-auto rounded-medium border border-default-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-default-200 bg-default-50 text-default-600">
                  <tr><th className="px-3 py-2 font-medium">বিবরণ</th><th className="px-3 py-2 text-right font-medium">দাম</th><th className="px-3 py-2" /></tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.key} className="border-b border-default-100 last:border-0">
                      <td className="px-3 py-2">{i.name}</td>
                      <td className="px-3 py-2 text-right">{formatBDT(i.unitPrice)}</td>
                      <td className="px-3 py-2 text-right"><button type="button" className="text-danger hover:underline" onClick={() => setItems((p) => p.filter((x) => x.key !== i.key))}>বাদ দিন</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-4 text-sm text-default-500">এখনো কিছু যোগ হয়নি।</p>}
          <p className="mt-2 text-xs text-default-500">দাম সেভের সময় সিস্টেমের তালিকা থেকে নেওয়া হয়; এখানে দেখানো দাম শুধু আনুমানিক।</p>
        </section>

        {/* ডিসকাউন্ট ও রেফারার */}
        <section className={`${panel} grid gap-4 md:grid-cols-2`}>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium" htmlFor="disc">ডিসকাউন্ট (%)</label>
            <input id="disc" className={field} value={discountStr} onChange={(e) => setDiscountStr(e.target.value)} inputMode="decimal" placeholder="০" disabled={!canDiscount} />
            <p className="text-xs text-default-500">{limitText}</p>
          </div>
          {percentNum > 0 && percentValid ? (
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium" htmlFor="ddoc">
                কোন ডাক্তারের লেখা ডিসকাউন্ট{settings.requireDiscountDoctor ? " *" : ""}
              </label>
              <select id="ddoc" className={field} value={discountDoctorId} onChange={(e) => setDiscountDoctorId(e.target.value)}>
                <option value="">বাছুন…</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          ) : <div />}
          {percentNum > 0 && percentValid ? (
            <div className="md:col-span-2">
              <Input label="ডিসকাউন্টের কারণ (ঐচ্ছিক)" value={discountReason} onValueChange={setDiscountReason} />
            </div>
          ) : null}
          {!percentValid ? <p role="alert" className="text-sm text-danger md:col-span-2">ডিসকাউন্ট ০ থেকে ১০০ এর মধ্যে হতে হবে (সর্বোচ্চ ২ দশমিক ঘর)</p> : null}
          {percentValid && percentNum > 0 && !policy.ok ? <p role="alert" className="text-sm text-danger md:col-span-2">{policy.message}</p> : null}
          {percentValid && policy.ok && policy.needsApproval ? <p className="text-sm text-warning-700 md:col-span-2">সীমার ওপরের ডিসকাউন্ট: আপনার অনুমোদনে রেকর্ড হবে।</p> : null}

          {referrers ? (
            <div className="flex flex-col gap-1 md:col-span-2">
              <label className="text-sm font-medium" htmlFor="ref">রেফারার (ঐচ্ছিক)</label>
              <select id="ref" className={field} value={referrerId} onChange={(e) => setReferrerId(e.target.value)}>
                <option value="">কেউ নেই</option>
                {referrers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
          ) : null}
        </section>

        {/* জমা */}
        {canPay ? (
          <section className={panel}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">টাকা জমা</h2>
              <div className="flex gap-2">
                <Button size="sm" variant="flat" onPress={() => addPayLine(Math.max(0, remaining))} isDisabled={!calc}>{payLines.length ? "আরেকটা মাধ্যম" : "পুরো টাকা নিন"}</Button>
              </div>
            </div>
            {payLines.length === 0 ? <p className="text-sm text-default-500">জমা না নিলে পুরো বিল বাকি থাকবে।</p> : null}
            <div className="flex flex-col gap-2">
              {payLines.map((l) => (
                <div key={l.key} className="grid grid-cols-[110px_1fr_1fr_auto] items-center gap-2">
                  <select aria-label="মাধ্যম" className={field} value={l.method} onChange={(e) => setPay(l.key, { method: e.target.value })}>
                    {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                  </select>
                  <input aria-label="টাকা" className={field} value={l.amount} onChange={(e) => setPay(l.key, { amount: e.target.value })} inputMode="decimal" placeholder="টাকা" />
                  <input aria-label="ট্রানজ্যাকশন রেফারেন্স" className={field} value={l.txnRef} onChange={(e) => setPay(l.key, { txnRef: e.target.value })} placeholder={l.method === "cash" ? "রেফারেন্স (ঐচ্ছিক)" : "TrxID"} />
                  <button type="button" className="px-2 text-danger" aria-label="লাইন বাদ দিন" onClick={() => setPayLines((p) => p.filter((x) => x.key !== l.key))}>×</button>
                </div>
              ))}
            </div>
            {payInvalid ? <p role="alert" className="mt-2 text-sm text-danger">টাকার ঘরে সঠিক সংখ্যা দিন (যেমন 450 বা 450.50)</p> : null}
            {paySum > total ? <p role="alert" className="mt-2 text-sm text-danger">জমা মোট বিলের বেশি হয়ে গেছে</p> : null}
          </section>
        ) : null}

        <section className={panel}>
          <Input label="নোট (ঐচ্ছিক)" value={note} onValueChange={setNote} />
        </section>
      </div>

      {/* মোট */}
      <aside className="h-fit rounded-medium border border-default-200 bg-white p-5 lg:sticky lg:top-6">
        <h2 className="mb-3 font-semibold">হিসাব</h2>
        {calc ? (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            <dt>সাবটোটাল</dt><dd className="text-right">{formatBDT(calc.subtotal)}</dd>
            {calc.discountAmount > 0 ? (<><dt>ডিসকাউন্ট ({toBnDigits(calc.discountPercent)}%)</dt><dd className="text-right">- {formatBDT(calc.discountAmount)}</dd></>) : null}
            {calc.taxAmount > 0 ? (<><dt>ভ্যাট ({toBnDigits(calc.taxPercent)}%)</dt><dd className="text-right">{formatBDT(calc.taxAmount)}</dd></>) : null}
            <dt className="border-t border-default-200 pt-2 text-base font-semibold">মোট</dt>
            <dd className="border-t border-default-200 pt-2 text-right text-base font-semibold">{formatBDT(calc.total)}</dd>
            {canPay ? (<><dt>জমা</dt><dd className="text-right">{formatBDT(paySum)}</dd><dt className="font-medium">বাকি</dt><dd className="text-right font-medium">{formatBDT(Math.max(0, remaining))}</dd></>) : null}
          </dl>
        ) : <p className="text-sm text-danger">হিসাব করা যাচ্ছে না, ইনপুট দেখুন।</p>}

        {error ? <p role="alert" className="mt-4 text-sm text-danger">{error}</p> : null}
        <Button className="mt-4 w-full" color="primary" onPress={save} isLoading={saving} isDisabled={saving}>
          {canPrint ? "সেভ করে প্রিন্ট" : "সেভ করুন"}
        </Button>
      </aside>
    </div>
  );
}
