"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa } from "@/lib/money.js";

const fieldClass =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

const METHODS = [["cash", "ক্যাশ"], ["bkash", "বিকাশ"], ["nagad", "নগদ"], ["bank", "ব্যাংক"], ["card", "কার্ড"], ["other", "অন্যান্য"]];

export default function SubscriptionActions({ clinicId, status, state }) {
  const router = useRouter();
  const suspended = status === "suspended";
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [mode, setMode] = useState("months"); // months | custom
  const [months, setMonths] = useState("1");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [txnRef, setTxnRef] = useState("");
  const [note, setNote] = useState("");
  const [reactivate, setReactivate] = useState(true);

  const [reason, setReason] = useState("");
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  const base = `/api/super-admin/subscriptions/${clinicId}`;

  async function submitPayment(e) {
    e.preventDefault();
    setError(""); setMessage("");
    const paisa = takaToPaisa(amount === "" ? "0" : amount);
    if (paisa === null) return setError("টাকার পরিমাণ ঠিক নয় (যেমন ১২০০ বা ১২০০.৫০)");
    const body = { amount: paisa, method, txnRef, note, reactivate: suspended && reactivate };
    if (mode === "months") body.months = Number(months);
    else { body.periodStart = periodStart; body.periodEnd = periodEnd; }

    setBusy("pay");
    const res = await apiFetch(`${base}/payments`, { method: "POST", body });
    setBusy("");
    if (!res.ok) return setError(res.error);
    setMessage(`পেমেন্ট রেকর্ড হয়েছে, নতুন পিরিয়ড ${res.data.payment.periodStart} থেকে ${res.data.payment.periodEnd}`);
    setAmount(""); setTxnRef(""); setNote("");
    router.refresh();
  }

  async function doSuspend() {
    setError(""); setMessage("");
    setBusy("suspend");
    const res = await apiFetch(`${base}/suspend`, { method: "POST", body: { reason } });
    setBusy("");
    if (!res.ok) return setError(res.error);
    setConfirmSuspend(false); setReason("");
    setMessage("ক্লিনিক স্থগিত করা হয়েছে (সঙ্গে সঙ্গে কার্যকর হতে সর্বোচ্চ ১ মিনিট লাগতে পারে)");
    router.refresh();
  }

  async function doReactivate() {
    setError(""); setMessage("");
    setBusy("reactivate");
    const res = await apiFetch(`${base}/reactivate`, { method: "POST", body: {} });
    setBusy("");
    if (!res.ok) return setError(res.error);
    const st = res.data.info?.state;
    setMessage(st === "expired" ? "ক্লিনিক চালু করা হয়েছে, কিন্তু মেয়াদ শেষ হয়ে আছে বলে ঢুকতে পারবে না। আগে পেমেন্ট/নবায়ন করুন।" : "ক্লিনিক আবার চালু করা হয়েছে");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {message ? <p role="status" className="text-sm text-success">{message}</p> : null}

      <form onSubmit={submitPayment} className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-4">
        <h2 className="text-base font-semibold md:col-span-4">পেমেন্ট রেকর্ড ও নবায়ন</h2>
        <Input label="পরিমাণ (টাকা)" value={amount} onValueChange={setAmount} inputMode="decimal" isRequired />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">মাধ্যম</span>
          <select className={fieldClass} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">পিরিয়ড</span>
          <select className={fieldClass} value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="months">মাস ধরে (স্বয়ংক্রিয়)</option>
            <option value="custom">নিজে তারিখ দেব</option>
          </select>
        </label>
        {mode === "months" ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">কত মাস</span>
            <select className={fieldClass} value={months} onChange={(e) => setMonths(e.target.value)}>
              {[1, 2, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} মাস</option>)}
            </select>
            <span className="text-xs text-default-500">মেয়াদ থাকলে তার পরের দিন থেকে, নইলে আজ থেকে</span>
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">শুরু</span>
              <input type="date" className={fieldClass} value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
            </label>
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">শেষ (দিনসহ)</span>
              <input type="date" className={fieldClass} value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
            </label>
          </div>
        )}
        <Input label="ট্রানজ্যাকশন রেফারেন্স (ঐচ্ছিক)" value={txnRef} onValueChange={setTxnRef} className="md:col-span-2" />
        <Input label="নোট (ঐচ্ছিক)" value={note} onValueChange={setNote} className="md:col-span-2" />
        {suspended ? (
          <label className="flex items-center gap-2 text-sm md:col-span-4">
            <input type="checkbox" checked={reactivate} onChange={(e) => setReactivate(e.target.checked)} />
            ক্লিনিক এখন স্থগিত আছে, এই পেমেন্টের সঙ্গে আবার চালু করুন
          </label>
        ) : null}
        <div className="md:col-span-4">
          <Button type="submit" color="primary" isLoading={busy === "pay"}>পেমেন্ট সেভ ও নবায়ন করুন</Button>
        </div>
      </form>

      <section className="flex flex-col gap-3 rounded-medium border border-default-200 bg-white p-5">
        <h2 className="text-base font-semibold">স্থগিত / চালু</h2>
        {suspended ? (
          <div className="flex items-center gap-3">
            <p className="text-sm text-default-600">ক্লিনিক এখন স্থগিত। স্টাফ ঢুকতে পারছে না, ডেটা নিরাপদ আছে।</p>
            <Button color="primary" onPress={doReactivate} isLoading={busy === "reactivate"}>আবার চালু করুন</Button>
          </div>
        ) : confirmSuspend ? (
          <div className="flex flex-col gap-3 md:max-w-md">
            <Input label="স্থগিতের কারণ (অডিটে লেখা হবে)" value={reason} onValueChange={setReason} isRequired />
            <div className="flex gap-3">
              <Button color="danger" onPress={doSuspend} isLoading={busy === "suspend"} isDisabled={reason.trim().length < 3}>নিশ্চিত, স্থগিত করুন</Button>
              <Button variant="flat" onPress={() => setConfirmSuspend(false)}>বাতিল</Button>
            </div>
          </div>
        ) : (
          <div>
            <Button color="danger" variant="flat" onPress={() => setConfirmSuspend(true)}>ক্লিনিক স্থগিত করুন</Button>
            {state === "expired" ? <p className="mt-2 text-xs text-default-500">মেয়াদ শেষ হয়ে থাকলে এমনিতেই ঢুকতে পারে না; স্থগিত করা লাগে শুধু জোর করে বন্ধ করতে।</p> : null}
          </div>
        )}
      </section>
    </div>
  );
}
