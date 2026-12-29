"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";

/** খরচ মোছা (নিশ্চিতকরণসহ) */
export function DeleteExpenseButton({ id }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function del() {
    if (!window.confirm("এই খরচ মুছবেন? (অডিট লগে থাকবে)")) return;
    setBusy(true);
    const r = await apiFetch(`/api/v1/expenses/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!r.ok) window.alert(r.error);
    else router.refresh();
  }
  return <button type="button" onClick={del} disabled={busy} className="text-sm text-danger disabled:opacity-50">মুছুন</button>;
}
