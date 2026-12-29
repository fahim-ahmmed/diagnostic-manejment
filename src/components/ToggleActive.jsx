"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";

export default function ToggleActive({ url, active }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    const r = await apiFetch(url, { method: "PATCH", body: { active: !active } });
    setBusy(false);
    if (!r.ok) window.alert(r.error);
    else router.refresh();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className="text-sm text-default-600 hover:text-primary disabled:opacity-50"
    >
      {active ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
    </button>
  );
}
