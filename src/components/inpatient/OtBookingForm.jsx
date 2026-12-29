"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa } from "@/lib/money.js";

export default function OtBookingForm({ admissions = [], doctors = [], defaultDate = "" }) {
  const router = useRouter();
  const [admissionId, setAdmissionId] = useState(admissions[0]?.id || "");
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:30");
  const [otRoom, setOtRoom] = useState("OT-1");
  const [procedure, setProcedure] = useState("");
  const [surgeonId, setSurgeonId] = useState(doctors[0]?.id || "");
  const [anaesthetistName, setAnaesthetistName] = useState("");
  const [assistantName, setAssistantName] = useState("");
  const [chargeTaka, setChargeTaka] = useState("");
  const [addChargeToAdmission, setAddChargeToAdmission] = useState(true);
  const [note, setNote] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!admissionId) return setError("ভর্তি রোগী বাছাই করুন");
    const chargePaisa = takaToPaisa(chargeTaka === "" ? "0" : chargeTaka);
    if (chargePaisa === null) return setError("OT চার্জ সঠিক নয়");

    setLoading(true);
    const r = await apiFetch("/api/v1/ot", {
      method: "POST",
      body: {
        admissionId,
        date,
        startTime,
        endTime,
        otRoom,
        procedure,
        surgeonId: surgeonId || null,
        anaesthetistName,
        assistantName,
        chargeAmount: chargePaisa,
        addChargeToAdmission,
        note,
      },
    });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    router.push(`/dashboard/ot?date=${encodeURIComponent(date)}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm md:col-span-2">
          <span className="font-medium">ভর্তি রোগী</span>
          <select value={admissionId} onChange={(e) => setAdmissionId(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">রোগী বাছাই করুন</option>
            {admissions.map((a) => (
              <option key={a.id} value={a.id}>{a.admissionNo} — {a.patient?.name} ({a.bedLabel})</option>
            ))}
          </select>
        </label>
        <Input label="তারিখ (YYYY-MM-DD)" type="date" value={date} onValueChange={setDate} isRequired />
        <Input label="OT রুম" value={otRoom} onValueChange={setOtRoom} isRequired />
        <Input label="শুরুর সময় (HH:MM)" type="time" value={startTime} onValueChange={setStartTime} isRequired />
        <Input label="শেষের সময় (HH:MM)" type="time" value={endTime} onValueChange={setEndTime} isRequired />
        <Input label="অপারেশনের নাম (Procedure)" value={procedure} onValueChange={setProcedure} isRequired className="md:col-span-2" />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">সার্জন</span>
          <select value={surgeonId} onChange={(e) => setSurgeonId(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">বাছাই করুন</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
        <Input label="অ্যানেস্থেটিস্ট" value={anaesthetistName} onValueChange={setAnaesthetistName} />
        <Input label="সহকারী" value={assistantName} onValueChange={setAssistantName} />
        <Input label="OT চার্জ (টাকা)" value={chargeTaka} onValueChange={setChargeTaka} inputMode="decimal" />
        <Input label="নোট" value={note} onValueChange={setNote} className="md:col-span-2" />
        <div className="md:col-span-2">
          <Switch isSelected={addChargeToAdmission} onValueChange={setAddChargeToAdmission}>ভর্তির চূড়ান্ত বিলে OT চার্জ যোগ করুন</Switch>
        </div>
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>OT বুকিং সংরক্ষণ করুন</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/ot")}>বাতিল</Button>
      </div>
    </form>
  );
}
