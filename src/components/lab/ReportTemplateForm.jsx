"use client";
import { useState } from "react";
import { Button, Input, Switch } from "@heroui/react";
import ImageField from "@/components/ImageField.jsx";
import LabReportView from "@/components/lab/LabReportView.jsx";
import { apiFetch } from "@/lib/client-api.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

const TOGGLES = [
  ["showLogo", "লোগো দেখাবে"],
  ["showPatientNo", "রোগী নম্বর"],
  ["showAge", "বয়স"],
  ["showGender", "লিঙ্গ"],
  ["showPhone", "মোবাইল"],
  ["showInvoiceNo", "ইনভয়েস নম্বর"],
  ["showSampleInfo", "নমুনা নম্বর ও সংগ্রহের সময়"],
  ["showUnit", "একক কলাম"],
  ["showRange", "রেফারেন্স রেঞ্জ কলাম"],
  ["showFlag", "H/L/C চিহ্ন"],
  ["showVerifyCode", "যাচাই কোড"],
  ["pageBreakPerTest", "প্রতি টেস্ট আলাদা পাতায়"],
];

const DUMMY = [
  {
    testCode: "CBC", testName: "Complete Blood Count",
    patient: { name: "রহিম উদ্দিন", patientNo: "P-000123", age: 35, ageUnit: "year", gender: "male", phone: "01712345678" },
    invoiceNo: "INV-2026-000123", sampleBarcode: "S26-000123", sampleCollectedAt: new Date().toISOString(),
    results: [
      { key: "hb", name: "Hemoglobin", unit: "g/dL", value: "11.2", flag: "L", range: "13 – 17" },
      { key: "wbc", name: "Total WBC", unit: "/cmm", value: "7200", flag: "N", range: "4000 – 11000" },
      { key: "plt", name: "Platelet", unit: "/cmm", value: "250000", flag: "N", range: "150000 – 450000" },
    ],
    note: "", version: 1, verifyCode: "ABCD2345", approvedByName: "ডা. নমুনা", approvedAt: new Date().toISOString(),
  },
];

export default function ReportTemplateForm({ initial, clinic, versions }) {
  const [cfg, setCfg] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const set = (k) => (v) => setCfg((c) => ({ ...c, [k]: v }));

  const addSig = () =>
    setCfg((c) => ({
      ...c,
      signatories: [...(c.signatories || []), { id: `s${Date.now().toString(36)}`, name: "", designation: "", degree: "", signature: "", testCodes: "" }],
    }));
  const updSig = (i, patch) => setCfg((c) => ({ ...c, signatories: c.signatories.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setLoading(true);
    const r = await apiFetch("/api/v1/lab/report-template", { method: "PUT", body: cfg });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaved(true);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5">
          <h2 className="text-base font-semibold">শিরোনাম ও লেখা</h2>
          <Input label="রিপোর্টের শিরোনাম" value={cfg.title} onValueChange={set("title")} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">কাগজ</span>
            <select className={field} value={cfg.paper} onChange={(e) => set("paper")(e.target.value)}>
              <option value="A4">A4</option>
              <option value="A5">A5</option>
            </select>
          </label>
          <Input label="হেডার লেখা" value={cfg.headerText} onValueChange={set("headerText")} description="লোগোর নিচে (যেমন ল্যাব লাইসেন্স নম্বর)" />
          <Input label="ফুটার লেখা" value={cfg.footerText} onValueChange={set("footerText")} />
          <Input label="দাবিত্যাগ (disclaimer)" value={cfg.disclaimer} onValueChange={set("disclaimer")} />
        </section>

        <section className="rounded-medium border border-default-200 bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">কী কী দেখাবে</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {TOGGLES.map(([k, label]) => (
              <Switch key={k} isSelected={!!cfg[k]} onValueChange={set(k)}>{label}</Switch>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">স্বাক্ষরকারী (সর্বোচ্চ ৬)</h2>
            <Button type="button" size="sm" variant="flat" isDisabled={(cfg.signatories || []).length >= 6} onPress={addSig}>যোগ করুন</Button>
          </div>
          {(cfg.signatories || []).length === 0 ? <p className="text-sm text-default-500">কেউ নেই। রিপোর্টে স্বাক্ষরের অংশ আসবে না।</p> : null}
          {(cfg.signatories || []).map((s, i) => (
            <div key={s.id} className="grid gap-3 rounded-medium border border-default-100 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="নাম" value={s.name} onValueChange={(v) => updSig(i, { name: v })} isRequired />
                <Input label="পদবি" value={s.designation} onValueChange={(v) => updSig(i, { designation: v })} />
                <Input label="ডিগ্রি" value={s.degree} onValueChange={(v) => updSig(i, { degree: v })} />
                <Input label="শুধু এই টেস্ট কোডের জন্য" value={s.testCodes} onValueChange={(v) => updSig(i, { testCodes: v })} description="কমা দিয়ে (যেমন CBC, ESR); ফাঁকা = সব টেস্ট" />
              </div>
              <ImageField label="স্বাক্ষরের ছবি (ঐচ্ছিক)" value={s.signature} onChange={(v) => updSig(i, { signature: v })} maxKB={200} />
              <button type="button" className="w-fit text-sm text-danger" onClick={() => setCfg((c) => ({ ...c, signatories: c.signatories.filter((_, idx) => idx !== i) }))}>বাদ দিন</button>
            </div>
          ))}
        </section>

        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        {saved ? <p className="text-sm text-success">নতুন সংস্করণ সেভ হয়েছে। নতুন প্রিন্ট থেকে এটা প্রযোজ্য।</p> : null}
        <div>
          <Button type="submit" color="primary" isLoading={loading}>নতুন সংস্করণ সেভ করুন</Button>
          {versions?.length ? (
            <p className="mt-2 text-xs text-default-500">
              ভার্সন ইতিহাস: {versions.map((v) => `v${v.version}${v.active ? " (সক্রিয়)" : ""}`).join(", ")}
            </p>
          ) : null}
        </div>
      </form>

      <div className="min-w-0">
        <p className="mb-2 text-sm font-medium text-default-600">লাইভ প্রিভিউ (নমুনা ডেটা)</p>
        <div className="origin-top-left overflow-auto rounded-medium border border-default-200 bg-default-50 p-3">
          <LabReportView config={cfg} clinic={clinic} items={DUMMY} />
        </div>
      </div>
    </div>
  );
}
