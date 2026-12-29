"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, takaToPaisa, toBnDigits } from "@/lib/money.js";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/lib/inpatient/constants.js";

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15";

export default function AdmissionForm({ doctors = [], availableBeds = [], initialBedId = "" }) {
  const router = useRouter();

  const [patientQuery, setPatientQuery] = useState("");
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [doctorId, setDoctorId] = useState(doctors[0]?.id || "");
  const [bedId, setBedId] = useState(
    availableBeds.some((b) => b.id === initialBedId) ? initialBedId : availableBeds[0]?.id || ""
  );
  const [plannedDays, setPlannedDays] = useState("1");
  const [provisionalDiagnosis, setProvisionalDiagnosis] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianRelation, setGuardianRelation] = useState("");
  const [note, setNote] = useState("");

  const [advanceTaka, setAdvanceTaka] = useState("");
  const [advanceMethod, setAdvanceMethod] = useState("cash");
  const [advanceTxnRef, setAdvanceTxnRef] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const chosenBed = availableBeds.find((b) => b.id === bedId) || null;
  const daysNum = Math.max(1, Number(plannedDays) || 1);
  const estTotalPaisa = chosenBed ? (chosenBed.dailyCharge || 0) * daysNum : 0;
  const advPaisa = advanceTaka.trim() === "" ? 0 : Math.max(0, takaToPaisa(advanceTaka) || 0);
  const duePaisa = Math.max(0, estTotalPaisa - advPaisa);

  async function searchPatients() {
    setError("");
    const q = patientQuery.trim();
    if (!q) return;
    const r = await apiFetch(`/api/v1/patients?q=${encodeURIComponent(q)}`);
    if (!r.ok) return setError(r.error);
    setPatients(r.data?.patients || []);
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!patientId) return setError("আগে রোগী খুঁজুন এবং বাছাই করুন");
    if (!bedId) return setError("একটি ফাঁকা কেবিন বা বেড বাছাই করুন");
    if (!doctorId) return setError("দায়িত্বপ্রাপ্ত ডাক্তার বাছাই করুন");

    const bookingSummary = `বুকিং: ${toBnDigits(daysNum)} দিন · মোট: ${formatBDT(estTotalPaisa)} · জমা: ${formatBDT(advPaisa)} · বাকি: ${formatBDT(duePaisa)}`;
    const body = {
      patientId,
      bedId,
      doctorId,
      provisionalDiagnosis,
      guardian: { name: guardianName, phone: guardianPhone, relation: guardianRelation },
      note: note ? `${bookingSummary} | ${note}` : bookingSummary,
    };

    if (advanceTaka.trim() !== "" && Number(advanceTaka) > 0) {
      const paisa = takaToPaisa(advanceTaka);
      if (paisa === null || paisa <= 0) return setError("অগ্রিম টাকার অঙ্ক সঠিক নয়");
      body.initialAdvance = { amount: paisa, method: advanceMethod, txnRef: advanceTxnRef };
    }

    setLoading(true);
    const r = await apiFetch("/api/v1/inpatient/admissions", { method: "POST", body });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    router.push(`/dashboard/inpatient/${r.data.admission.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      {/* ১. রোগী নির্বাচন */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">১. রোগী নির্বাচন</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={patientQuery}
            onChange={(e) => setPatientQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                searchPatients();
              }
            }}
            placeholder="রোগীর নাম, মোবাইল নম্বর বা রোগী আইডি লিখে খুঁজুন..."
            className={`${inputCls} max-w-md`}
          />
          <button
            type="button"
            onClick={searchPatients}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            খুঁজুন
          </button>
        </div>

        {patients.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {patients.map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => {
                  setPatientId(p.id);
                  setSelectedPatient(p);
                  if (!guardianName && p.guardianName) setGuardianName(p.guardianName);
                }}
                className={`rounded-xl border px-3.5 py-2 text-left text-sm transition ${
                  patientId === p.id
                    ? "border-teal-600 bg-teal-50 ring-2 ring-teal-500/20"
                    : "border-slate-200 hover:border-teal-500"
                }`}
              >
                <p className="font-bold text-slate-900">{p.name}</p>
                <p className="text-xs text-slate-500">{p.patientNo} · {p.phone}</p>
              </button>
            ))}
          </div>
        ) : null}

        {selectedPatient ? (
          <p className="mt-3 text-sm font-semibold text-emerald-700">
            ✓ নির্বাচিত রোগী: {selectedPatient.name} ({selectedPatient.patientNo})
          </p>
        ) : null}
      </section>

      {/* ২. ফাঁকা কেবিন/বেড, কত দিন ও ডাক্তার */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">২. ফাঁকা কেবিন / বেড এবং সময়কাল</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            <span>ফাঁকা কেবিন / বেড</span>
            <select className={inputCls} value={bedId} onChange={(e) => setBedId(e.target.value)} required>
              <option value="">ফাঁকা কেবিন বা বেড বাছাই করুন</option>
              {availableBeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.wardName} — {b.number} ({formatBDT(b.dailyCharge)}/দিন)
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            <span>কত দিনের জন্য বুকিং (দিন)</span>
            <input
              type="number"
              min="1"
              max="180"
              className={inputCls}
              value={plannedDays}
              onChange={(e) => setPlannedDays(e.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            <span>দায়িত্বপ্রাপ্ত ডাক্তার</span>
            <select className={inputCls} value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              <option value="">ডাক্তার বাছাই করুন</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}{d.specialty ? ` (${d.specialty})` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 md:col-span-3">
            <span>প্রাথমিক রোগ নির্ণয় / কারণ (ঐচ্ছিক)</span>
            <input
              className={inputCls}
              value={provisionalDiagnosis}
              onChange={(e) => setProvisionalDiagnosis(e.target.value)}
              placeholder="যেমন: জ্বর / অপারেশন পরবর্তী পর্যবেক্ষণ"
            />
          </label>
        </div>
      </section>

      {/* ৩. ভাড়া, অগ্রিম (Paid) ও বাকি (Due) হিসাব */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">৩. ভাড়া, জমা (অগ্রিম) ও বাকি (Due)</h2>
        {chosenBed ? (
          <div className="mt-3 grid gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-4 sm:grid-cols-3">
            <div>
              <div className="text-xs text-slate-600">মোট ভাড়া ({toBnDigits(daysNum)} দিন)</div>
              <div className="mt-0.5 text-lg font-extrabold text-slate-900">{formatBDT(estTotalPaisa)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-600">এখন জমা (অগ্রিম)</div>
              <div className="mt-0.5 text-lg font-extrabold text-emerald-700">{formatBDT(advPaisa)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-600">বাকি থাকবে (Due)</div>
              <div className="mt-0.5 text-lg font-extrabold text-rose-700">{formatBDT(duePaisa)}</div>
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            <span>এখন জমা টাকা (০ বা ফাঁকা রাখলে পুরোটাই বাকি থাকবে)</span>
            <input
              type="number"
              min="0"
              className={inputCls}
              value={advanceTaka}
              onChange={(e) => setAdvanceTaka(e.target.value)}
              placeholder="যেমন: 2000 (না দিলে ফাঁকা রাখুন)"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            <span>পেমেন্ট মাধ্যম</span>
            <select className={inputCls} value={advanceMethod} onChange={(e) => setAdvanceMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            <span>অভিভাবকের নাম ও মোবাইল (ঐচ্ছিক)</span>
            <input
              className={inputCls}
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder="অভিভাবকের নাম"
            />
          </label>
        </div>
      </section>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="flex justify-end gap-3">
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
        >
          {loading ? "বুকিং হচ্ছে..." : "কেবিন / বেড বুকিং কনফার্ম করুন"}
        </button>
      </div>
    </form>
  );
}
