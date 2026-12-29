"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa, paisaToTakaString } from "@/lib/money.js";

export default function TestForm({ test = null, categories = [] }) {
  const router = useRouter();
  const isEdit = !!test;

  const [code, setCode] = useState(test?.code ?? "");
  const [name, setName] = useState(test?.name ?? "");
  const [category, setCategory] = useState(test?.category ?? "");
  const [price, setPrice] = useState(paisaToTakaString(test?.price ?? 0));
  const [sampleType, setSampleType] = useState(test?.sampleType ?? "");
  const [preparation, setPreparation] = useState(test?.preparation ?? "");
  const [reportTime, setReportTime] = useState(test?.reportTime ?? "");
  const [active, setActive] = useState(test?.active ?? true);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const paisa = takaToPaisa(price === "" ? "0" : price);
    if (paisa === null) {
      setError("দাম ঠিক নয় (যেমন 450 বা 450.50)");
      return;
    }
    const body = {
      name,
      category: category || "অন্যান্য",
      price: paisa,
      sampleType,
      preparation,
      reportTime,
      active,
    };
    if (!isEdit) body.code = code;

    setLoading(true);
    const r = await apiFetch(isEdit ? `/api/v1/tests/${test.id}` : "/api/v1/tests", {
      method: isEdit ? "PATCH" : "POST",
      body,
    });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    router.push("/dashboard/tests");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <Input
          label="কোড"
          value={code}
          onValueChange={(v) => setCode(v.toUpperCase())}
          isRequired
          isDisabled={isEdit}
          description={isEdit ? "কোড পরে বদলানো যায় না" : "ইংরেজি অক্ষর/সংখ্যা, যেমন CBC"}
        />
        <Input label="টেস্টের নাম" value={name} onValueChange={setName} isRequired />
        <div className="flex flex-col gap-1">
          <Input label="ক্যাটাগরি" value={category} onValueChange={setCategory} description="যেমন: Pathology, Radiology" list="category-list" />
          <datalist id="category-list">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <Input label="দাম (টাকা)" value={price} onValueChange={setPrice} inputMode="decimal" isRequired />
        <Input label="নমুনার ধরন" value={sampleType} onValueChange={setSampleType} description="যেমন: Blood, Urine" />
        <Input label="রিপোর্ট পেতে সময়" value={reportTime} onValueChange={setReportTime} description="যেমন: ২৪ ঘণ্টা" />
        <Input label="প্রস্তুতি (রোগীকে যা করতে হবে)" value={preparation} onValueChange={setPreparation} className="md:col-span-2" />
        <div className="md:col-span-2">
          <Switch isSelected={active} onValueChange={setActive}>সক্রিয় (বিলিংয়ে আসবে)</Switch>
        </div>
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>{isEdit ? "পরিবর্তন সেভ করুন" : "টেস্ট যোগ করুন"}</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/tests")}>বাতিল</Button>
      </div>
    </form>
  );
}
