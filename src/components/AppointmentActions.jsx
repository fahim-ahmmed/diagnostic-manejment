"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";
import { nextStatuses } from "@/lib/opd/status.js";

const LABELS = { arrived: "উপস্থিত", seen: "দেখা হয়েছে", cancelled: "বাতিল", no_show: "আসেনি" };
const STYLE = { cancelled: "text-danger", no_show: "text-default-500" };

export default function AppointmentActions({ id, status, canUpdate }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function change(to) {
    let cancelReason;
    if (to === "cancelled") {
      cancelReason = window.prompt("বাতিলের কারণ লিখুন:");
      if (!cancelReason || !cancelReason.trim()) return;
    }
    setBusy(true);
    const r = await apiFetch(`/api/v1/appointments/${id}`, { method: "PATCH", body: { status: to, cancelReason } });
    setBusy(false);
    if (!r.ok) window.alert(r.error);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm">
      {canUpdate
        ? nextStatuses(status).map((to) => (
            <button
              key={to}
              type="button"
              disabled={busy}
              onClick={() => change(to)}
              className={`${STYLE[to] || "text-primary"} hover:underline disabled:opacity-50`}
            >
              {LABELS[to]}
            </button>
          ))
        : null}
      <Link href={`/dashboard/appointments/${id}/print`} className="text-default-600 hover:text-primary">
        স্লিপ
      </Link>
    </div>
  );
}
