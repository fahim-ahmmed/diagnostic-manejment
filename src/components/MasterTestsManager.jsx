"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import CsvImportCard from "@/components/CsvImportCard.jsx";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa, paisaToTakaString, formatBDT } from "@/lib/money.js";

const EMPTY = { code: "", name: "", category: "", price: "", sampleType: "", preparation: "", reportTime: "" };

export default function MasterTestsManager({ tests }) {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function startEdit(t) {
    setEditingId(t.id);
    setForm({
      code: t.code,
      name: t.name,
      category: t.category,
      price: paisaToTakaString(t.suggestedPrice),
      sampleType: t.sampleType || "",
      preparation: t.preparation || "",
      reportTime: t.reportTime || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() {
    setEditingId(null);
    setForm(EMPTY);
    setError("");
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const paisa = takaToPaisa(form.price === "" ? "0" : form.price);
    if (paisa === null) {
      setError("দাম ঠিক নয়");
      return;
    }
    const body = {
      name: form.name,
      category: form.category || "অন্যান্য",
      suggestedPrice: paisa,
      sampleType: form.sampleType,
      preparation: form.preparation,
      reportTime: form.reportTime,
    };
    if (!editingId) body.code = form.code;

    setLoading(true);
    const r = await apiFetch(editingId ? `/api/super-admin/master-tests/${editingId}` : "/api/super-admin/master-tests", {
      method: editingId ? "PATCH" : "POST",
      body,
    });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    reset();
    router.refresh();
  }

  async function onDelete(t) {
    if (!window.confirm(`"${t.name}" মাস্টার তালিকা থেকে মুছবেন? (ক্লিনিকে কপি হওয়া টেস্ট থাকবে)`)) return;
    const r = await apiFetch(`/api/super-admin/master-tests/${t.id}`, { method: "DELETE" });
    if (!r.ok) window.alert(r.error);
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={onSubmit} className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-3">
        <h2 className="text-base font-semibold md:col-span-3">{editingId ? "মাস্টার টেস্ট এডিট" : "নতুন মাস্টার টেস্ট"}</h2>
        <Input label="কোড" value={form.code} onValueChange={(v) => set("code")(v.toUpperCase())} isRequired isDisabled={!!editingId} />
        <Input label="নাম" value={form.name} onValueChange={set("name")} isRequired />
        <Input label="ক্যাটাগরি" value={form.category} onValueChange={set("category")} />
        <Input label="প্রস্তাবিত দাম (টাকা)" value={form.price} onValueChange={set("price")} inputMode="decimal" />
        <Input label="নমুনা" value={form.sampleType} onValueChange={set("sampleType")} />
        <Input label="রিপোর্ট সময়" value={form.reportTime} onValueChange={set("reportTime")} />
        <Input label="প্রস্তুতি" value={form.preparation} onValueChange={set("preparation")} className="md:col-span-3" />
        {error ? <p role="alert" className="text-sm text-danger md:col-span-3">{error}</p> : null}
        <div className="flex gap-3 md:col-span-3">
          <Button type="submit" color="primary" isLoading={loading}>{editingId ? "সেভ করুন" : "যোগ করুন"}</Button>
          {editingId ? <Button type="button" variant="flat" onPress={reset}>বাতিল</Button> : null}
        </div>
      </form>

      <CsvImportCard
        endpoint="/api/super-admin/master-tests/import"
        title="CSV থেকে মাস্টার টেস্ট ইমপোর্ট"
        description="একসাথে অনেক টেস্ট যোগ বা আপডেট করুন। “দাম” কলাম প্রস্তাবিত দাম হিসেবে যাবে; ক্লিনিক কপি করে নিজের দাম বসাবে।"
      />

      <section className="rounded-medium border border-default-200 bg-white">
        <h2 className="border-b border-default-200 px-5 py-3 text-base font-semibold">মাস্টার তালিকা ({tests.length})</h2>
        {tests.length === 0 ? (
          <p className="p-5 text-sm text-default-500">এখনো কিছু নেই। উপরে যোগ করুন বা CSV ইমপোর্ট করুন।</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-default-200 bg-default-50 text-default-600">
                <tr>
                  <th className="px-4 py-2 font-medium">কোড</th>
                  <th className="px-4 py-2 font-medium">নাম</th>
                  <th className="px-4 py-2 font-medium">ক্যাটাগরি</th>
                  <th className="px-4 py-2 font-medium">প্রস্তাবিত দাম</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => (
                  <tr key={t.id} className="border-b border-default-100 last:border-0">
                    <td className="px-4 py-2 font-mono text-xs">{t.code}</td>
                    <td className="px-4 py-2">{t.name}</td>
                    <td className="px-4 py-2 text-default-600">{t.category}</td>
                    <td className="px-4 py-2">{formatBDT(t.suggestedPrice)}</td>
                    <td className="space-x-3 px-4 py-2 text-right">
                      <button type="button" className="text-primary hover:underline" onClick={() => startEdit(t)}>এডিট</button>
                      <button type="button" className="text-danger hover:underline" onClick={() => onDelete(t)}>মুছুন</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
