"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

export default function PatientForm({ patient = null }) {
  const router = useRouter();
  const isEdit = !!patient;

  const [name, setName] = useState(patient?.name ?? "");
  const [age, setAge] = useState(patient ? String(patient.age) : "");
  const [ageUnit, setAgeUnit] = useState(patient?.ageUnit ?? "year");
  const [gender, setGender] = useState(patient?.gender ?? "");
  const [phone, setPhone] = useState(patient?.phone ?? "");
  const [guardianName, setGuardianName] = useState(patient?.guardianName ?? "");
  const [bloodGroup, setBloodGroup] = useState(patient?.bloodGroup ?? "");
  const [address, setAddress] = useState(patient?.address ?? "");
  const [notes, setNotes] = useState(patient?.notes ?? "");

  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const ageNum = Number(age);
    if (age === "" || Number.isNaN(ageNum)) {
      setError("বয়স সংখ্যায় লিখুন");
      return;
    }
    if (!gender) {
      setError("লিঙ্গ বাছুন");
      return;
    }
    setLoading(true);
    const r = await apiFetch(isEdit ? `/api/v1/patients/${patient.id}` : "/api/v1/patients", {
      method: isEdit ? "PATCH" : "POST",
      body: { name, age: ageNum, ageUnit, gender, phone, guardianName, bloodGroup, address, notes },
    });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    if (isEdit) {
      setSaved(true);
      router.refresh();
    } else {
      router.push(`/dashboard/patients/${r.data.patient.id}`);
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <Input label="রোগীর নাম" value={name} onValueChange={setName} isRequired />
        <Input label="মোবাইল (ঐচ্ছিক)" value={phone} onValueChange={setPhone} inputMode="tel" description="01XXXXXXXXX" />

        <div className="grid grid-cols-[2fr_1fr] gap-3">
          <Input label="বয়স" value={age} onValueChange={setAge} inputMode="numeric" isRequired />
          <label className="flex flex-col gap-1 text-xs text-default-600">
            একক
            <select className={`${field} h-full`} value={ageUnit} onChange={(e) => setAgeUnit(e.target.value)}>
              <option value="year">বছর</option>
              <option value="month">মাস</option>
              <option value="day">দিন</option>
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">লিঙ্গ</span>
          <select className={field} value={gender} onChange={(e) => setGender(e.target.value)} required>
            <option value="">বাছুন</option>
            <option value="male">পুরুষ</option>
            <option value="female">মহিলা</option>
            <option value="other">অন্যান্য</option>
          </select>
        </label>

        <Input label="অভিভাবক/স্বামী/পিতার নাম" value={guardianName} onValueChange={setGuardianName} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">রক্তের গ্রুপ</span>
          <select className={field} value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
            <option value="">জানা নেই</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </label>

        <Input label="ঠিকানা" value={address} onValueChange={setAddress} className="md:col-span-2" />
        <Input label="নোট" value={notes} onValueChange={setNotes} className="md:col-span-2" />
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-success">সেভ হয়েছে।</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>{isEdit ? "পরিবর্তন সেভ করুন" : "রোগী যোগ করুন"}</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/patients")}>
          {isEdit ? "তালিকায় ফিরুন" : "বাতিল"}
        </Button>
      </div>
    </form>
  );
}
