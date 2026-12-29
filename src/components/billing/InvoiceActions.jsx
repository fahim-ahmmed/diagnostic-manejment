"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, paisaToTakaString, takaToPaisa } from "@/lib/money.js";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/billing/constants.js";

const field = "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

const newKey = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/** বাকি আদায়, রিফান্ড ও বাতিল। দেখানো/লুকানো সার্ভার থেকে আসা can* ফ্ল্যাগে; আসল অনুমতি API তে যাচাই হয় */
export default function InvoiceActions({ invoice, canPay, canRefund, canCancel }) {
  const router = useRouter();
  const [open, setOpen] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [txnRef, setTxnRef] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());

  const active = invoice.status === "active";
  if (!active) return null;

  function toggle(name) {
    setError("");
    setReason("");
    setTxnRef("");
    setAmount(name === "pay" ? paisaToTakaString(invoice.due) : name === "refund" ? paisaToTakaString(invoice.paid) : "");
    setOpen(open === name ? "" : name);
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    let url;
    let body;
    if (open === "cancel") {
      url = `/api/v1/invoices/${invoice.id}/cancel`;
      body = { reason };
    } else {
      const paisa = takaToPaisa(amount);
      if (!paisa) return setError("টাকার পরিমাণ সঠিক দিন (যেমন 450 বা 450.50)");
      url = `/api/v1/invoices/${invoice.id}/${open === "pay" ? "payments" : "refund"}`;
      body = open === "pay" ? { amount: paisa, method, txnRef: txnRef || undefined, idempotencyKey: key.current } : { amount: paisa, method, reason };
    }
    setBusy(true);
    const r = await apiFetch(url, { method: "POST", body });
    setBusy(false);
    if (!r.ok) {
      if (r.status) key.current = newKey(); // সার্ভার উত্তর দিয়েছে, তাই নতুন চেষ্টায় নতুন চাবি
      return setError(r.error);
    }
    key.current = newKey();
    setOpen("");
    router.refresh();
  }

  return (
    <section className="rounded-medium border border-default-200 bg-white p-5">
      <div className="flex flex-wrap gap-2">
        {canPay && invoice.due > 0 ? <Button size="sm" color="primary" onPress={() => toggle("pay")}>বাকি আদায় ({formatBDT(invoice.due)})</Button> : null}
        {canRefund && invoice.paid > 0 ? <Button size="sm" variant="flat" onPress={() => toggle("refund")}>রিফান্ড</Button> : null}
        {canCancel ? <Button size="sm" variant="flat" color="danger" onPress={() => toggle("cancel")}>ইনভয়েস বাতিল</Button> : null}
      </div>

      {open ? (
        <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-2">
          {open === "cancel" && invoice.paid > 0 ? (
            <p role="alert" className="text-sm text-warning-800 md:col-span-2">
              এই ইনভয়েসে {formatBDT(invoice.paid)} জমা আছে। আগে “রিফান্ড” করে পুরো টাকা ফেরত দিন, তারপর বাতিল করুন।
            </p>
          ) : null}
          {open !== "cancel" ? (
            <>
              <label className="flex flex-col gap-1 text-sm"><span className="font-medium">{open === "pay" ? "কত টাকা নিচ্ছেন" : "কত টাকা ফেরত"}</span>
                <input className={field} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" /></label>
              <label className="flex flex-col gap-1 text-sm"><span className="font-medium">মাধ্যম</span>
                <select className={field} value={method} onChange={(e) => setMethod(e.target.value)}>
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                </select></label>
            </>
          ) : null}
          {open === "pay" ? (
            <label className="flex flex-col gap-1 text-sm md:col-span-2"><span className="font-medium">ট্রানজ্যাকশন রেফারেন্স (ঐচ্ছিক)</span>
              <input className={field} value={txnRef} onChange={(e) => setTxnRef(e.target.value)} /></label>
          ) : (
            <label className="flex flex-col gap-1 text-sm md:col-span-2"><span className="font-medium">কারণ (আবশ্যক)</span>
              <input className={field} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          )}
          {error ? <p role="alert" className="text-sm text-danger md:col-span-2">{error}</p> : null}
          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" color={open === "cancel" ? "danger" : "primary"} isLoading={busy}>
              {open === "pay" ? "টাকা নিন" : open === "refund" ? "রিফান্ড করুন" : "বাতিল নিশ্চিত করুন"}
            </Button>
            <Button type="button" variant="flat" onPress={() => setOpen("")}>থাক</Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
