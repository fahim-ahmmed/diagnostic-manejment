"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatAge } from "@/lib/patients/age.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

const EMPTY_NEW = { name: "", age: "", ageUnit: "year", gender: "", phone: "", address: "" };

export default function BookingForm({ doctors, today, maxDate, prefillPatient = null, canCreatePatient = true }) {
  const router = useRouter();

  // রোগী
  const [patient, setPatient] = useState(prefillPatient);
  const [mode, setMode] = useState("search"); // search | new
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [newPatient, setNewPatient] = useState(EMPTY_NEW);

  // ডাক্তার, তারিখ, স্লট
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(today);
  const [avail, setAvail] = useState(null);
  const [availError, setAvailError] = useState("");
  const [slotStart, setSlotStart] = useState("");
  const [notes, setNotes] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // রোগী খোঁজা (debounce)
  useEffect(() => {
    if (mode !== "search" || patient || q.trim().length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    setSearching(true);
    const t = setTimeout(async () => {
      const r = await apiFetch(`/api/v1/patients?q=${encodeURIComponent(q.trim())}&limit=8`);
      if (!alive) return;
      setSearching(false);
      setResults(r.ok ? r.data.patients : []);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, mode, patient]);

  // স্লট ও বাকি সিরিয়াল
  useEffect(() => {
    setAvail(null);
    setAvailError("");
    setSlotStart("");
    if (!doctorId || !date) return;
    let alive = true;
    apiFetch(`/api/v1/appointments/availability?doctorId=${doctorId}&date=${date}`).then((r) => {
      if (!alive) return;
      if (!r.ok) {
        setAvailError(r.error);
        return;
      }
      setAvail(r.data);
      const open = r.data.slots.filter((s) => s.remaining > 0);
      if (open.length === 1) setSlotStart(open[0].start);
    });
    return () => {
      alive = false;
    };
  }, [doctorId, date]);

  const setN = (k) => (v) => setNewPatient((p) => ({ ...p, [k]: v }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");

    const body = { doctorId, date, notes };
    if (slotStart) body.slotStart = slotStart;

    if (patient) {
      body.patientId = patient.id;
    } else if (mode === "new") {
      const age = Number(newPatient.age);
      if (!newPatient.name.trim() || newPatient.age === "" || Number.isNaN(age) || !newPatient.gender) {
        setError("নতুন রোগীর নাম, বয়স ও লিঙ্গ দিন");
        return;
      }
      body.newPatient = { ...newPatient, age };
    } else {
      setError("রোগী বাছুন বা নতুন রোগী যোগ করুন");
      return;
    }
    if (!doctorId) {
      setError("ডাক্তার বাছুন");
      return;
    }

    setLoading(true);
    const r = await apiFetch("/api/v1/appointments", { method: "POST", body });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    router.push(`/dashboard/appointments/${r.data.appointment.id}/print?auto=1`);
    router.refresh();
  }

  const doctor = doctors.find((d) => d.id === doctorId);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      {/* ১. রোগী */}
      <section className="rounded-medium border border-default-200 bg-white p-5">
        <h2 className="mb-3 text-base font-semibold">১. রোগী</h2>

        {patient ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-medium bg-default-50 p-3 text-sm">
            <div>
              <p className="font-medium">{patient.name} <span className="font-mono text-xs text-default-500">{patient.patientNo}</span></p>
              <p className="text-default-600">{formatAge(patient.age, patient.ageUnit)} · {patient.phone || "ফোন নেই"}</p>
            </div>
            <button type="button" className="text-primary hover:underline" onClick={() => { setPatient(null); setQ(""); }}>
              অন্য রোগী
            </button>
          </div>
        ) : (
          <>
            <div className="mb-3 flex gap-4 text-sm">
              <button type="button" onClick={() => setMode("search")} className={mode === "search" ? "font-semibold text-primary" : "text-default-600"}>
                বিদ্যমান রোগী খুঁজুন
              </button>
              {canCreatePatient ? (
                <button type="button" onClick={() => setMode("new")} className={mode === "new" ? "font-semibold text-primary" : "text-default-600"}>
                  নতুন রোগী
                </button>
              ) : null}
            </div>

            {mode === "search" ? (
              <div className="flex flex-col gap-2">
                <input
                  type="search"
                  className={field}
                  placeholder="নাম, মোবাইল বা রোগী নম্বর (কমপক্ষে ২ অক্ষর)"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  autoFocus
                />
                {searching ? <p className="text-xs text-default-500">খোঁজা হচ্ছে…</p> : null}
                {results.length > 0 ? (
                  <ul className="divide-y divide-default-100 rounded-medium border border-default-200">
                    {results.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => setPatient(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-default-50">
                          <span>{p.name} <span className="font-mono text-xs text-default-500">{p.patientNo}</span></span>
                          <span className="text-xs text-default-500">{formatAge(p.age, p.ageUnit)} · {p.phone || "-"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : q.trim().length >= 2 && !searching ? (
                  <p className="text-sm text-default-500">কাউকে পাওয়া যায়নি। {canCreatePatient ? "“নতুন রোগী” তে গিয়ে যোগ করুন।" : ""}</p>
                ) : null}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <Input label="নাম" value={newPatient.name} onValueChange={setN("name")} isRequired />
                <Input label="মোবাইল (ঐচ্ছিক)" value={newPatient.phone} onValueChange={setN("phone")} inputMode="tel" />
                <div className="grid grid-cols-[2fr_1fr] gap-3">
                  <Input label="বয়স" value={newPatient.age} onValueChange={setN("age")} inputMode="numeric" isRequired />
                  <select className={`${field} self-end`} value={newPatient.ageUnit} onChange={(e) => setN("ageUnit")(e.target.value)} aria-label="বয়সের একক">
                    <option value="year">বছর</option>
                    <option value="month">মাস</option>
                    <option value="day">দিন</option>
                  </select>
                </div>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">লিঙ্গ</span>
                  <select className={field} value={newPatient.gender} onChange={(e) => setN("gender")(e.target.value)}>
                    <option value="">বাছুন</option>
                    <option value="male">পুরুষ</option>
                    <option value="female">মহিলা</option>
                    <option value="other">অন্যান্য</option>
                  </select>
                </label>
                <Input label="ঠিকানা (ঐচ্ছিক)" value={newPatient.address} onValueChange={setN("address")} className="md:col-span-2" />
              </div>
            )}
          </>
        )}
      </section>

      {/* ২. ডাক্তার ও সময় */}
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <h2 className="text-base font-semibold md:col-span-2">২. ডাক্তার ও তারিখ</h2>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">ডাক্তার</span>
          <select className={field} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">বাছুন</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}{d.specialty ? ` (${d.specialty})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">তারিখ</span>
          <input type="date" className={field} value={date} min={today} max={maxDate} onChange={(e) => setDate(e.target.value)} />
        </label>

        {doctorId ? (
          <div className="md:col-span-2">
            {availError ? <p className="text-sm text-danger">{availError}</p> : null}
            {!avail && !availError ? <p className="text-sm text-default-500">স্লট দেখা হচ্ছে…</p> : null}
            {avail && avail.message ? <p className="text-sm text-danger">{avail.message}</p> : null}
            {avail && avail.slots.length === 0 ? (
              <p className="text-sm text-warning-700">এই তারিখে ডাক্তার বসেন না (অথবা ছুটিতে আছেন)। অন্য তারিখ বাছুন।</p>
            ) : null}
            {avail && avail.slots.length > 0 ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">সময় ও সিরিয়াল</span>
                {avail.slots.map((s) => (
                  <label
                    key={s.start}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-medium border px-3 py-2 text-sm ${
                      s.remaining === 0 ? "cursor-not-allowed border-default-100 text-default-400" : slotStart === s.start ? "border-primary bg-primary-50" : "border-default-200"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <input type="radio" name="slot" disabled={s.remaining === 0} checked={slotStart === s.start} onChange={() => setSlotStart(s.start)} />
                      {toBnDigits(s.start)} – {toBnDigits(s.end)}
                    </span>
                    <span>{s.remaining === 0 ? "সিরিয়াল শেষ" : `বাকি ${toBnDigits(s.remaining)}টি (মোট ${toBnDigits(s.maxSerial)})`}</span>
                  </label>
                ))}
              </div>
            ) : null}
            {doctor ? <p className="mt-3 text-sm text-default-600">ভিজিট ফি: <b>{formatBDT(doctor.visitFee)}</b> (বিলিং ফেজে ইনভয়েসে যুক্ত হবে)</p> : null}
          </div>
        ) : null}

        <Input label="নোট (ঐচ্ছিক)" value={notes} onValueChange={setNotes} className="md:col-span-2" />
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>সিরিয়াল দিন ও স্লিপ প্রিন্ট</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/appointments")}>বাতিল</Button>
      </div>
    </form>
  );
}
