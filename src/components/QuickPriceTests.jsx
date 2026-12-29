"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";

export function InlinePriceCell({ id, pricePaisa }) {
  const [taka, setTaka] = useState(String(Math.round((pricePaisa || 0) / 100)));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save() {
    const num = Number(taka);
    if (Number.isNaN(num) || num < 0) return;
    setSaving(true);
    setSaved(false);
    const r = await apiFetch(`/api/v1/tests/${id}`, {
      method: "PATCH",
      body: { price: Math.round(num * 100) },
    });
    setSaving(false);
    if (r.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs font-semibold text-slate-500">৳</span>
      <input
        type="number"
        min="0"
        step="10"
        value={taka}
        onChange={(e) => setTaka(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          }
        }}
        className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
      />
      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
      >
        {saving ? "..." : saved ? "✓" : "সেভ"}
      </button>
    </div>
  );
}

export function DeleteTestButton({ id, name }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    if (!window.confirm(`“${name}” টেস্টটি কি স্থায়ীভাবে মুছে ফেলতে চান?`)) return;
    setBusy(true);
    const r = await apiFetch(`/api/v1/tests/${id}`, { method: "DELETE" });
    setBusy(false);
    if (r.ok) router.refresh();
  }

  return (
    <button
      type="button"
      onClick={onDelete}
      disabled={busy}
      className="text-rose-600 transition hover:text-rose-800 hover:underline disabled:opacity-50"
    >
      {busy ? "..." : "মুছুন"}
    </button>
  );
}
