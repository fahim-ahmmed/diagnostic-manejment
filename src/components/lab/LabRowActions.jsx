"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";

// ওয়ার্কলিস্টের সারির দ্রুত কাজ
export default function LabRowActions({ id, status, perms }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function collect() {
    setBusy(true);
    const r = await apiFetch(`/api/v1/lab/orders/${id}/action`, { method: "POST", body: { action: "collect" } });
    setBusy(false);
    if (!r.ok) window.alert(r.error);
    router.refresh();
  }

  const primaryLabel =
    status === "result_entered" ? (perms.approve ? "অনুমোদন" : "দেখুন")
    : status === "approved" || status === "delivered" ? "রিপোর্ট"
    : perms.entry ? "ফলাফল" : "দেখুন";

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm">
      {status === "ordered" && perms.entry ? (
        <button type="button" disabled={busy} onClick={collect} className="text-primary hover:underline disabled:opacity-50">নমুনা নিলাম</button>
      ) : null}
      <Link href={`/dashboard/lab/orders/${id}`} className="text-primary hover:underline">{primaryLabel}</Link>
      <Link href={`/dashboard/lab/orders/${id}/label`} className="text-default-600 hover:text-primary">লেবেল</Link>
    </div>
  );
}
