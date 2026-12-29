"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";

export default function DueReminderButton({ invoiceId, disabled = false }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function send() {
    setBusy(true);
    setError("");
    const r = await apiFetch("/api/v1/sms/due-reminder", { method: "POST", body: { invoiceId } });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else {
      setDone(true);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={send}
        disabled={busy || disabled || done}
        className="rounded-medium bg-primary px-3 py-1.5 text-xs text-white disabled:opacity-50"
      >
        {done ? "পাঠানো হয়েছে" : busy ? "পাঠানো হচ্ছে…" : "SMS পাঠান"}
      </button>
      {error ? <p role="alert" className="max-w-xs text-right text-xs text-danger-600">{error}</p> : null}
    </div>
  );
}
