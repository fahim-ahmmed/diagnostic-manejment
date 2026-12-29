"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { paisaToTakaString, takaToPaisa } from "@/lib/money.js";
import {
  BABY_OUTCOME_LABELS,
  BABY_OUTCOMES,
  DELIVERY_TYPE_LABELS,
  DELIVERY_TYPES,
  STATUTORY_BIRTH_NOTICE,
} from "@/lib/inpatient/constants.js";

export default function DeliveryForm({ admissions = [], doctors = [], deliveryPackages = [] }) {
  const router = useRouter();
  const [admissionId, setAdmissionId] = useState(admissions[0]?.id || "");
  const [type, setType] = useState("normal");
  const [doctorId, setDoctorId] = useState(doctors[0]?.id || "");
  const [assistantName, setAssistantName] = useState("");
  const [anaesthetistName, setAnaesthetistName] = useState("");
  const [motherCondition, setMotherCondition] = useState("স্থিতিশীল");
  const [complications, setComplications] = useState("");

  const [babyGender, setBabyGender] = useState("male");
  const [babyWeight, setBabyWeight] = useState("3000");
  const [babyOutcome, setBabyOutcome] = useState("live");
  const [babyCondition, setBabyCondition] = useState("ভালো");
  const [birthTime, setBirthTime] = useState("");

  const defaultPkg = deliveryPackages.find((p) => p.type === "normal");
  const [packageName, setPackageName] = useState(defaultPkg?.name || "নরমাল ডেলিভারি প্যাকেজ");
  const [packagePriceTaka, setPackagePriceTaka] = useState(paisaToTakaString(defaultPkg?.price ?? 0));
  const [extraName, setExtraName] = useState("");
  const [extraPriceTaka, setExtraPriceTaka] = useState("");
  const [billToAdmission, setBillToAdmission] = useState(true);
  const [note, setNote] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function onTypeChange(nextType) {
    setType(nextType);
    const pkg = deliveryPackages.find((p) => p.type === nextType);
    if (pkg) {
      setPackageName(pkg.name);
      setPackagePriceTaka(paisaToTakaString(pkg.price));
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!admissionId) return setError("ভর্তি রোগী বাছাই করুন");
    const pkgPaisa = takaToPaisa(packagePriceTaka === "" ? "0" : packagePriceTaka);
    if (pkgPaisa === null) return setError("প্যাকেজ দাম সঠিক নয়");

    const extraCharges = [];
    if (extraName.trim() && extraPriceTaka.trim() !== "") {
      const ep = takaToPaisa(extraPriceTaka);
      if (ep === null) return setError("বাড়তি চার্জের টাকা সঠিক নয়");
      extraCharges.push({ name: extraName.trim(), amount: ep, qty: 1 });
    }

    setLoading(true);
    const r = await apiFetch("/api/v1/delivery", {
      method: "POST",
      body: {
        admissionId,
        type,
        doctorId: doctorId || null,
        assistantName,
        anaesthetistName,
        motherCondition,
        complications,
        babies: [
          {
            gender: babyGender,
            weightGrams: Math.max(0, Math.trunc(Number(babyWeight) || 0)),
            outcome: babyOutcome,
            condition: babyCondition,
            birthTime,
          },
        ],
        packageName,
        packagePrice: pkgPaisa,
        extraCharges,
        billToAdmission,
        note,
      },
    });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    router.push("/dashboard/delivery");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <p className="rounded-medium border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
        {STATUTORY_BIRTH_NOTICE}
      </p>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">ডেলিভারি ও টিমের তথ্য</h2>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">ভর্তি রোগী</span>
          <select value={admissionId} onChange={(e) => setAdmissionId(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">রোগী বাছাই করুন</option>
            {admissions.map((a) => (
              <option key={a.id} value={a.id}>{a.admissionNo} — {a.patient?.name} ({a.bedLabel})</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">ডেলিভারির ধরন</span>
          <select value={type} onChange={(e) => onTypeChange(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            {DELIVERY_TYPES.map((t) => (
              <option key={t} value={t}>{DELIVERY_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">দায়িত্বপ্রাপ্ত ডাক্তার</span>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">বাছাই করুন</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
        <Input label="সহকারী" value={assistantName} onValueChange={setAssistantName} />
        <Input label="অ্যানেস্থেটিস্ট" value={anaesthetistName} onValueChange={setAnaesthetistName} />
        <Input label="মায়ের অবস্থা" value={motherCondition} onValueChange={setMotherCondition} />
        <Input label="জটিলতা (যদি থাকে)" value={complications} onValueChange={setComplications} className="md:col-span-2" />
      </section>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-3">
        <h2 className="font-semibold md:col-span-3">নবজাতকের তথ্য</h2>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">লিঙ্গ</span>
          <select value={babyGender} onChange={(e) => setBabyGender(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="male">ছেলে</option>
            <option value="female">মেয়ে</option>
            <option value="other">অন্যান্য</option>
          </select>
        </label>
        <Input label="ওজন (গ্রাম)" value={babyWeight} onValueChange={setBabyWeight} inputMode="numeric" />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">ফলাফল</span>
          <select value={babyOutcome} onChange={(e) => setBabyOutcome(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            {BABY_OUTCOMES.map((o) => (
              <option key={o} value={o}>{BABY_OUTCOME_LABELS[o]}</option>
            ))}
          </select>
        </label>
        <Input label="নবজাতকের অবস্থা" value={babyCondition} onValueChange={setBabyCondition} className="md:col-span-2" />
        <Input label="জন্মের সময়" value={birthTime} onValueChange={setBirthTime} placeholder="যেমন: ১০:৩০ AM" />
      </section>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">ডেলিভারি প্যাকেজ ও বাড়তি চার্জ</h2>
        <Input label="প্যাকেজের নাম" value={packageName} onValueChange={setPackageName} />
        <Input label="প্যাকেজ দাম (টাকা)" value={packagePriceTaka} onValueChange={setPackagePriceTaka} inputMode="decimal" />
        <Input label="বাড়তি চার্জের বিবরণ (ঐচ্ছিক)" value={extraName} onValueChange={setExtraName} />
        <Input label="বাড়তি চার্জ (টাকা)" value={extraPriceTaka} onValueChange={setExtraPriceTaka} inputMode="decimal" />
        <Input label="নোট" value={note} onValueChange={setNote} className="md:col-span-2" />
        <div className="md:col-span-2">
          <Switch isSelected={billToAdmission} onValueChange={setBillToAdmission}>ভর্তির চূড়ান্ত বিলে স্বয়ংক্রিয়ভাবে যোগ করুন</Switch>
        </div>
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>ডেলিভারি রেকর্ড সংরক্ষণ করুন</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/delivery")}>বাতিল</Button>
      </div>
    </form>
  );
}
