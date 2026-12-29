"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";

export default function TopUpForm({ clinicId, clinicName }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1) {
      setError("ক্রেডিটের পরিমাণ পূর্ণসংখ্যা হতে হবে");
      return;
    }
    setBusy(true);
    const r = await apiFetch("/api/super-admin/sms-credits", { method: "POST", body: { clinicId, amount: n, note } });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else {
      setAmount("");
      setNote("");
      router.refresh();
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-start justify-end gap-2" aria-label={`${clinicName} এ ক্রেডিট যোগ`}>
      <input
        type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)}
        placeholder="ক্রেডিট" aria-label="ক্রেডিট" className="w-24 rounded-medium border border-default-200 px-2 py-1.5 text-sm"
      />
      <input
        value={note} onChange={(e) => setNote(e.target.value)} placeholder="নোট (ঐচ্ছিক)" aria-label="নোট" maxLength={200}
        className="w-40 rounded-medium border border-default-200 px-2 py-1.5 text-sm"
      />
      <button type="submit" disabled={busy} className="rounded-medium bg-primary px-3 py-1.5 text-sm text-white disabled:opacity-50">
        {busy ? "…" : "যোগ করুন"}
      </button>
      {error ? <p role="alert" className="w-full text-right text-xs text-danger-600">{error}</p> : null}
    </form>
  );
}
