"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { paisaToTakaString, takaToPaisa } from "@/lib/money.js";
import { BED_BILLING_MODE_LABELS, BED_BILLING_MODES } from "@/lib/inpatient/constants.js";

export default function InpatientSettingsForm({ settings, template }) {
  const router = useRouter();
  const [bedBillingMode, setBedBillingMode] = useState(settings.bedBillingMode || "calendar_night");
  const [graceMinutes, setGraceMinutes] = useState(String(settings.per24hGraceMinutes ?? 0));
  const [requireDiscountDoctor, setRequireDiscountDoctor] = useState(settings.requireDiscountDoctor !== false);
  const [birthFormHeader, setBirthFormHeader] = useState(settings.birthFormHeader || "");
  const [birthFormFooter, setBirthFormFooter] = useState(settings.birthFormFooter || "");

  const normalPkg = (settings.deliveryPackages || []).find((p) => p.type === "normal");
  const csecPkg = (settings.deliveryPackages || []).find((p) => p.type === "c_section");
  const [normalPrice, setNormalPrice] = useState(paisaToTakaString(normalPkg?.price ?? 1500000));
  const [csecPrice, setCsecPrice] = useState(paisaToTakaString(csecPkg?.price ?? 3500000));

  const [tplTitle, setTplTitle] = useState(template?.config?.title || "ডিসচার্জ সামারি ও চূড়ান্ত বিল");
  const [tplPaper, setTplPaper] = useState(template?.config?.paper || "A4");
  const [tplFooter, setTplFooter] = useState(template?.config?.footerNote || "");

  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSaveSettings(e) {
    e.preventDefault();
    setError("");
    setSaved("");
    const np = takaToPaisa(normalPrice === "" ? "0" : normalPrice);
    const cp = takaToPaisa(csecPrice === "" ? "0" : csecPrice);
    if (np === null || cp === null) return setError("ডেলিভারি প্যাকেজের দাম সঠিক নয়");

    setLoading(true);
    const r1 = await apiFetch("/api/v1/settings/inpatient", {
      method: "PATCH",
      body: {
        bedBillingMode,
        per24hGraceMinutes: Math.max(0, Number(graceMinutes) || 0),
        requireDiscountDoctor,
        birthFormHeader,
        birthFormFooter,
        deliveryPackages: [
          { id: "normal", name: "নরমাল ডেলিভারি প্যাকেজ", type: "normal", price: np },
          { id: "c_section", name: "সিজারিয়ান ডেলিভারি প্যাকেজ", type: "c_section", price: cp },
        ],
      },
    });
    if (!r1.ok) {
      setLoading(false);
      return setError(r1.error);
    }
    const r2 = await apiFetch("/api/v1/inpatient/template", {
      method: "POST",
      body: { title: tplTitle, paper: tplPaper, footerNote: tplFooter },
    });
    setLoading(false);
    if (!r2.ok) return setError(r2.error);
    setSaved("সেটিংস ও ডিসচার্জ টেমপ্লেট সংরক্ষিত হয়েছে।");
    router.refresh();
  }

  return (
    <form onSubmit={onSaveSettings} className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">বেড ভাড়া ও ভর্তি নীতি</h2>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">বেড-দিন হিসাবের নিয়ম</span>
          <select value={bedBillingMode} onChange={(e) => setBedBillingMode(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            {BED_BILLING_MODES.map((m) => (
              <option key={m} value={m}>{BED_BILLING_MODE_LABELS[m]}</option>
            ))}
          </select>
        </label>
        <Input
          label="২৪ ঘণ্টা মোডে গ্রেস মিনিট"
          value={graceMinutes}
          onValueChange={setGraceMinutes}
          inputMode="numeric"
          description="২৪ ঘণ্টার পর এত মিনিট পর্যন্ত অতিরিক্ত দিন ধরা হবে না"
        />
        <div className="md:col-span-2">
          <Switch isSelected={requireDiscountDoctor} onValueChange={setRequireDiscountDoctor}>
            ডিসচার্জ ডিসকাউন্টে ডাক্তারের নাম বাধ্যতামূলক
          </Switch>
        </div>
      </section>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">ডেলিভারি প্যাকেজ ও জন্ম তথ্য ফর্ম</h2>
        <Input label="নরমাল ডেলিভারি প্যাকেজ (টাকা)" value={normalPrice} onValueChange={setNormalPrice} inputMode="decimal" />
        <Input label="সিজারিয়ান ডেলিভারি প্যাকেজ (টাকা)" value={csecPrice} onValueChange={setCsecPrice} inputMode="decimal" />
        <Input label="জন্ম ফর্মের শিরোনাম" value={birthFormHeader} onValueChange={setBirthFormHeader} className="md:col-span-2" />
        <Input label="জন্ম ফর্মের ফুটার নোট" value={birthFormFooter} onValueChange={setBirthFormFooter} className="md:col-span-2" />
      </section>

      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">ডিসচার্জ সামারি টেমপ্লেট (ভার্সন {template?.version ?? 0})</h2>
        <Input label="শিরোনাম" value={tplTitle} onValueChange={setTplTitle} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">কাগজের মাপ</span>
          <select value={tplPaper} onChange={(e) => setTplPaper(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="A4">A4</option>
            <option value="A5">A5</option>
          </select>
        </label>
        <Input label="ফুটার নোট" value={tplFooter} onValueChange={setTplFooter} className="md:col-span-2" />
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-success-700">{saved}</p> : null}
      <div>
        <Button type="submit" color="primary" isLoading={loading}>সংরক্ষণ করুন</Button>
      </div>
    </form>
  );
}
