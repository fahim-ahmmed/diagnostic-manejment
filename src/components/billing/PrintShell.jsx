"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import PrintDocument from "./PrintDocument.jsx";

// প্রিন্টের আগে print-log (printCount বাড়ে); প্রথম প্রিন্টে ওয়াটারমার্ক নেই, এরপর থেকে DUPLICATE
export default function PrintShell({ invoiceId, views, layout, initialDuplicate, auto = false, backHref, copies, paper }) {
  const [dup, setDup] = useState(initialDuplicate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const autoDone = useRef(false);

  async function doPrint() {
    if (busy) return;
    setBusy(true);
    setError("");
    const r = await apiFetch(`/api/v1/invoices/${invoiceId}/print-log`, { method: "POST", body: { copies, paper } });
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    window.print(); // ডায়ালগ বন্ধ হলে ফেরে
    setDup(true);
    setBusy(false);
  }

  useEffect(() => {
    if (auto && !autoDone.current) {
      autoDone.current = true;
      const t = setTimeout(doPrint, 400);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  const shown = views.map((v) => ({ ...v, isDuplicate: dup }));

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Button color="primary" onPress={doPrint} isLoading={busy}>{dup ? "আবার প্রিন্ট (ডুপ্লিকেট)" : "প্রিন্ট করুন"}</Button>
        <Link href={backHref} className="text-sm text-primary hover:underline">ইনভয়েসে ফিরুন</Link>
        <Link href="/dashboard/billing/new" className="text-sm text-primary hover:underline">নতুন বিল</Link>
        {error ? <span role="alert" className="text-sm text-danger">{error}</span> : null}
      </div>
      <PrintDocument views={shown} layout={layout} />
    </div>
  );
}
