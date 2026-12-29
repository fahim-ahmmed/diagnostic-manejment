"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import ImageField from "@/components/ImageField.jsx";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa, paisaToTakaString } from "@/lib/money.js";
import { WEEKDAYS_BN } from "@/lib/catalog/schedule.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

export default function DoctorForm({ doctor = null }) {
  const router = useRouter();
  const isEdit = !!doctor;

  const [name, setName] = useState(doctor?.name ?? "");
  const [degrees, setDegrees] = useState(doctor?.degrees ?? "");
  const [specialty, setSpecialty] = useState(doctor?.specialty ?? "");
  const [phone, setPhone] = useState(doctor?.phone ?? "");
  const [visitFee, setVisitFee] = useState(paisaToTakaString(doctor?.visitFee ?? 0));
  const [sortOrder, setSortOrder] = useState(String(doctor?.sortOrder ?? 0));
  const [photo, setPhoto] = useState(doctor?.photo ?? "");
  const [active, setActive] = useState(doctor?.active ?? true);
  const [schedule, setSchedule] = useState(
    (doctor?.schedule ?? []).map((s) => ({ ...s, maxSerial: String(s.maxSerial) }))
  );
  const [leaves, setLeaves] = useState(doctor?.leaves ?? []);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const updateSlot = (i, patch) =>
    setSchedule((list) => list.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  const updateLeave = (i, patch) =>
    setLeaves((list) => list.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");

    const fee = takaToPaisa(visitFee === "" ? "0" : visitFee);
    if (fee === null) {
      setError("ভিজিট ফি ঠিক নয় (যেমন 500 বা 500.50)");
      return;
    }

    const payload = {
      name,
      degrees,
      specialty,
      phone,
      photo,
      visitFee: fee,
      sortOrder: Number(sortOrder) || 0,
      active,
      schedule: schedule.map((s) => ({
        day: Number(s.day),
        start: s.start,
        end: s.end,
        maxSerial: Number(s.maxSerial),
      })),
      leaves: leaves.map((l) => ({ date: l.date, reason: l.reason || "" })),
    };

    setLoading(true);
    const r = await apiFetch(isEdit ? `/api/v1/doctors/${doctor.id}` : "/api/v1/doctors", {
      method: isEdit ? "PATCH" : "POST",
      body: payload,
    });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    router.push("/dashboard/doctors");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="text-base font-semibold md:col-span-2">ডাক্তারের তথ্য</h2>
        <Input label="নাম" value={name} onValueChange={setName} isRequired />
        <Input label="বিশেষত্ব" value={specialty} onValueChange={setSpecialty} description="যেমন: মেডিসিন, গাইনি" />
        <Input label="ডিগ্রি" value={degrees} onValueChange={setDegrees} description="যেমন: MBBS, FCPS" />
        <Input label="ফোন" value={phone} onValueChange={setPhone} />
        <Input label="ভিজিট ফি (টাকা)" value={visitFee} onValueChange={setVisitFee} inputMode="decimal" />
        <Input label="তালিকায় ক্রম (ছোট সংখ্যা আগে)" value={sortOrder} onValueChange={setSortOrder} inputMode="numeric" />
        <ImageField label="ছবি (ঐচ্ছিক)" value={photo} onChange={setPhoto} maxKB={200} hint="PNG/JPG/WebP, ২০০KB এর নিচে" />
        <div className="flex flex-col justify-center gap-3">
          <Switch isSelected={active} onValueChange={setActive}>সক্রিয় (সিরিয়ালে আসবে)</Switch>
        </div>
      </section>

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">সাপ্তাহিক শিডিউল</h2>
          <Button
            type="button"
            size="sm"
            variant="flat"
            onPress={() => setSchedule((l) => [...l, { day: 6, start: "10:00", end: "13:00", maxSerial: "20" }])}
          >
            স্লট যোগ করুন
          </Button>
        </div>
        {schedule.length === 0 ? (
          <p className="text-sm text-default-500">কোনো স্লট নেই। সিরিয়াল বুকিংয়ের জন্য অন্তত একটা স্লট দিন।</p>
        ) : (
          <div className="flex flex-col gap-3">
            {schedule.map((s, i) => (
              <div key={i} className="grid items-end gap-3 sm:grid-cols-[1.2fr_1fr_1fr_1fr_auto]">
                <label className="flex flex-col gap-1 text-xs text-default-600">
                  দিন
                  <select className={field} value={s.day} onChange={(e) => updateSlot(i, { day: Number(e.target.value) })}>
                    {WEEKDAYS_BN.map((d, idx) => (
                      <option key={idx} value={idx}>{d}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-default-600">
                  শুরু
                  <input type="time" className={field} value={s.start} onChange={(e) => updateSlot(i, { start: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-default-600">
                  শেষ
                  <input type="time" className={field} value={s.end} onChange={(e) => updateSlot(i, { end: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-default-600">
                  সর্বোচ্চ সিরিয়াল
                  <input type="number" min="1" max="500" className={field} value={s.maxSerial} onChange={(e) => updateSlot(i, { maxSerial: e.target.value })} />
                </label>
                <button type="button" className="pb-2 text-sm text-danger" onClick={() => setSchedule((l) => l.filter((_, idx) => idx !== i))}>
                  বাদ দিন
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">ছুটির দিন</h2>
          <Button type="button" size="sm" variant="flat" onPress={() => setLeaves((l) => [...l, { date: "", reason: "" }])}>
            ছুটি যোগ করুন
          </Button>
        </div>
        {leaves.length === 0 ? (
          <p className="text-sm text-default-500">কোনো ছুটি নেই।</p>
        ) : (
          <div className="flex flex-col gap-3">
            {leaves.map((l, i) => (
              <div key={i} className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto]">
                <label className="flex flex-col gap-1 text-xs text-default-600">
                  তারিখ
                  <input type="date" className={field} value={l.date} onChange={(e) => updateLeave(i, { date: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-default-600">
                  কারণ (ঐচ্ছিক)
                  <input type="text" className={field} value={l.reason || ""} onChange={(e) => updateLeave(i, { reason: e.target.value })} />
                </label>
                <button type="button" className="pb-2 text-sm text-danger" onClick={() => setLeaves((list) => list.filter((_, idx) => idx !== i))}>
                  বাদ দিন
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>{isEdit ? "পরিবর্তন সেভ করুন" : "ডাক্তার যোগ করুন"}</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/doctors")}>বাতিল</Button>
      </div>
    </form>
  );
}
