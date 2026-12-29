"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, takaToPaisa } from "@/lib/money.js";
import {
  ADMISSION_STATUS_LABELS,
  CHARGE_TYPE_LABELS,
  CHARGE_TYPES,
  DISCHARGE_STATUSES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
} from "@/lib/inpatient/constants.js";

export default function AdmissionActions({
  admission,
  billPreview,
  availableBeds = [],
  doctors = [],
  canWrite = false,
  canManage = false,
}) {
  const router = useRouter();
  const isOpen = admission.status === "admitted";

  // Advance form
  const [advTaka, setAdvTaka] = useState("");
  const [advMethod, setAdvMethod] = useState("cash");
  const [advRef, setAdvRef] = useState("");
  const [advNote, setAdvNote] = useState("");

  // Charge form
  const [chgType, setChgType] = useState("doctor_visit");
  const [chgName, setChgName] = useState("");
  const [chgTaka, setChgTaka] = useState("");
  const [chgQty, setChgQty] = useState("1");
  const [chgRefId, setChgRefId] = useState("");

  // Transfer form
  const [toBedId, setToBedId] = useState(availableBeds[0]?.id || "");
  const [transferReason, setTransferReason] = useState("");

  // Discharge form
  const [disStatus, setDisStatus] = useState("discharged");
  const [disNote, setDisNote] = useState("");
  const [finalDiagnosis, setFinalDiagnosis] = useState("");
  const [treatmentGiven, setTreatmentGiven] = useState("");
  const [conditionAtDischarge, setConditionAtDischarge] = useState("স্থিতিশীল");
  const [advice, setAdvice] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [discPercent, setDiscPercent] = useState("0");
  const [discDoctorId, setDiscDoctorId] = useState(admission.doctorId || "");
  const [discReason, setDiscReason] = useState("");
  const [preview, setPreview] = useState(billPreview);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  if (!isOpen) return null;

  async function onAddAdvance(e) {
    e.preventDefault();
    setError("");
    const paisa = takaToPaisa(advTaka);
    if (paisa === null || paisa <= 0) return setError("অগ্রিম অঙ্ক সঠিক নয়");
    setBusy("adv");
    const r = await apiFetch(`/api/v1/inpatient/admissions/${admission.id}/advances`, {
      method: "POST",
      body: { amount: paisa, method: advMethod, txnRef: advRef, note: advNote },
    });
    setBusy("");
    if (!r.ok) return setError(r.error);
    setAdvTaka("");
    setAdvRef("");
    setAdvNote("");
    router.refresh();
  }

  async function onAddCharge(e) {
    e.preventDefault();
    setError("");
    const paisa = takaToPaisa(chgTaka);
    const qty = Math.max(1, Number(chgQty) || 1);
    if (paisa === null) return setError("চার্জের টাকা সঠিক নয়");
    setBusy("chg");
    const r = await apiFetch(`/api/v1/inpatient/admissions/${admission.id}/charges`, {
      method: "POST",
      body: { type: chgType, name: chgName, amount: paisa, qty, refId: chgRefId },
    });
    setBusy("");
    if (!r.ok) return setError(r.error);
    setChgName("");
    setChgTaka("");
    setChgQty("1");
    setChgRefId("");
    router.refresh();
  }

  async function onDeleteCharge(chargeId) {
    setError("");
    setBusy(`del-${chargeId}`);
    const r = await apiFetch(`/api/v1/inpatient/admissions/${admission.id}/charges`, {
      method: "DELETE",
      body: { chargeId },
    });
    setBusy("");
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  async function onTransfer(e) {
    e.preventDefault();
    setError("");
    if (!toBedId) return setError("নতুন খালি বেড বাছাই করুন");
    setBusy("transfer");
    const r = await apiFetch(`/api/v1/inpatient/admissions/${admission.id}/transfer`, {
      method: "POST",
      body: { toBedId, reason: transferReason },
    });
    setBusy("");
    if (!r.ok) return setError(r.error);
    setTransferReason("");
    router.refresh();
  }

  async function onRefreshPreview() {
    setError("");
    const pct = Number(discPercent) || 0;
    setBusy("preview");
    const r = await apiFetch(`/api/v1/inpatient/admissions/${admission.id}/discharge?discountPercent=${encodeURIComponent(pct)}`);
    setBusy("");
    if (!r.ok) return setError(r.error);
    setPreview(r.data.bill);
  }

  async function onDischarge(e) {
    e.preventDefault();
    setError("");
    const pct = Number(discPercent) || 0;
    setBusy("discharge");
    const r = await apiFetch(`/api/v1/inpatient/admissions/${admission.id}/discharge`, {
      method: "POST",
      body: {
        status: disStatus,
        dischargeNote: disNote,
        dischargeSummary: { finalDiagnosis, treatmentGiven, conditionAtDischarge, advice, followUpDate },
        discountPercent: pct,
        discountDoctorId: pct > 0 ? discDoctorId || null : null,
        discountReason: discReason,
      },
    });
    setBusy("");
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? <p role="alert" className="rounded-medium bg-danger-50 p-3 text-sm text-danger">{error}</p> : null}

      {canWrite ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={onAddAdvance} className="flex flex-col gap-3 rounded-medium border border-default-200 bg-white p-5">
            <h2 className="font-semibold">অগ্রিম জমা নিন</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="টাকা" value={advTaka} onValueChange={setAdvTaka} inputMode="decimal" isRequired />
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">মাধ্যম</span>
                <select value={advMethod} onChange={(e) => setAdvMethod(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="ট্রানজ্যাকশন রেফারেন্স" value={advRef} onValueChange={setAdvRef} />
              <Input label="নোট" value={advNote} onValueChange={setAdvNote} />
            </div>
            <div>
              <Button type="submit" color="primary" isLoading={busy === "adv"}>অগ্রিম জমা করুন</Button>
            </div>
          </form>

          <form onSubmit={onAddCharge} className="flex flex-col gap-3 rounded-medium border border-default-200 bg-white p-5">
            <h2 className="font-semibold">দৈনিক / ম্যানুয়াল চার্জ যোগ করুন</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">ধরন</span>
                <select value={chgType} onChange={(e) => setChgType(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
                  {CHARGE_TYPES.filter((t) => t !== "bed").map((t) => (
                    <option key={t} value={t}>{CHARGE_TYPE_LABELS[t]}</option>
                  ))}
                </select>
              </label>
              <Input label="বিবরণ" value={chgName} onValueChange={setChgName} isRequired placeholder="যেমন: ডাক্তার রাউন্ড ভিজিট" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input label="দর (টাকা)" value={chgTaka} onValueChange={setChgTaka} inputMode="decimal" isRequired />
              <Input label="সংখ্যা" value={chgQty} onValueChange={setChgQty} inputMode="numeric" />
              <Input label="রেফারেন্স আইডি (টেস্ট/ইনভয়েস)" value={chgRefId} onValueChange={setChgRefId} />
            </div>
            <div>
              <Button type="submit" color="primary" isLoading={busy === "chg"}>চার্জ যোগ করুন</Button>
            </div>
          </form>
        </div>
      ) : null}

      {canWrite && (admission.charges || []).length > 0 ? (
        <section className="rounded-medium border border-default-200 bg-white p-4 text-sm">
          <h3 className="mb-2 font-medium text-default-700">চার্জ মুছুন (ডিসচার্জের আগে)</h3>
          <div className="flex flex-wrap gap-2">
            {admission.charges.map((c) => (
              <Button key={c.id} size="sm" variant="flat" color="danger" isLoading={busy === `del-${c.id}`} onPress={() => onDeleteCharge(c.id)}>
                মুছুন: {c.name} ({formatBDT(c.amount * (c.qty || 1))})
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {canWrite ? (
        <form onSubmit={onTransfer} className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-5">
          <div className="w-full font-semibold">বেড / ওয়ার্ড স্থানান্তর</div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">নতুন খালি বেড</span>
            <select value={toBedId} onChange={(e) => setToBedId(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
              <option value="">বেড বাছাই করুন</option>
              {availableBeds.map((b) => (
                <option key={b.id} value={b.id}>{b.wardName} / {b.number} ({formatBDT(b.dailyCharge)}/দিন)</option>
              ))}
            </select>
          </label>
          <Input label="কারণ" value={transferReason} onValueChange={setTransferReason} className="max-w-sm" />
          <Button type="submit" color="warning" isLoading={busy === "transfer"}>স্থানান্তর করুন</Button>
        </form>
      ) : null}

      {canManage ? (
        <form onSubmit={onDischarge} className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">ডিসচার্জ ও চূড়ান্ত বিল নিশ্চিতকরণ</h2>
            <Button type="button" size="sm" variant="flat" isLoading={busy === "preview"} onPress={onRefreshPreview}>বিল প্রিভিউ আপডেট</Button>
          </div>

          <div className="grid gap-3 rounded-medium bg-default-50 p-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <div><span className="block text-xs text-default-500">বেড ভাড়া</span><b>{formatBDT(preview.bedChargesTotal)}</b></div>
            <div><span className="block text-xs text-default-500">অন্যান্য চার্জ</span><b>{formatBDT(preview.manualChargesTotal)}</b></div>
            <div><span className="block text-xs text-default-500">ডিসকাউন্ট</span><b>- {formatBDT(preview.discountAmount)}</b></div>
            <div><span className="block text-xs text-default-500">মোট বিল</span><b>{formatBDT(preview.total)}</b></div>
            <div><span className="block text-xs text-default-500">মোট অগ্রিম</span><b>{formatBDT(preview.advancesTotal)}</b></div>
            <div>
              <span className="block text-xs text-default-500">{preview.refundDue > 0 ? "ফেরত প্রাপ্য" : "বাকি"}</span>
              <b className={preview.refundDue > 0 ? "text-success-700" : "text-warning-700"}>
                {formatBDT(preview.refundDue > 0 ? preview.refundDue : preview.due)}
              </b>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">ডিসচার্জের ধরন</span>
              <select value={disStatus} onChange={(e) => setDisStatus(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
                {DISCHARGE_STATUSES.map((s) => (
                  <option key={s} value={s}>{ADMISSION_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </label>
            <Input label="ডিসকাউন্ট (%)" value={discPercent} onValueChange={setDiscPercent} inputMode="decimal" />
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">ডিসকাউন্ট ডাক্তার (% &gt; ০ হলে)</span>
              <select value={discDoctorId} onChange={(e) => setDiscDoctorId(e.target.value)} className="rounded-medium border border-default-200 bg-white px-3 py-2">
                <option value="">বাছাই করুন</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <Input label="ডিসকাউন্টের কারণ" value={discReason} onValueChange={setDiscReason} />
            <Input label="চূড়ান্ত রোগ নির্ণয়" value={finalDiagnosis} onValueChange={setFinalDiagnosis} />
            <Input label="ডিসচার্জের সময় অবস্থা" value={conditionAtDischarge} onValueChange={setConditionAtDischarge} />
            <Input label="প্রদত্ত চিকিৎসা" value={treatmentGiven} onValueChange={setTreatmentGiven} className="md:col-span-2" />
            <Input label="ফলো-আপ তারিখ" value={followUpDate} onValueChange={setFollowUpDate} placeholder="যেমন: ৭ দিন পর" />
            <Input label="পরামর্শ (Advice)" value={advice} onValueChange={setAdvice} className="md:col-span-2" />
            <Input label="ডিসচার্জ নোট" value={disNote} onValueChange={setDisNote} />
          </div>

          <div>
            <Button type="submit" color="danger" isLoading={busy === "discharge"}>
              ডিসচার্জ নিশ্চিত ও চূড়ান্ত ইনভয়েস তৈরি করুন
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
