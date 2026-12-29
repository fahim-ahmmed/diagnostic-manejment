"use client";
import { useState } from "react";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";

const field = "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

export default function CommissionSettingsForm({ initial }) {
  const [commissionOn, setCommissionOn] = useState(initial.commissionOn);
  const [discountBorneBy, setBorne] = useState(initial.discountBorneBy);
  const [share, setShare] = useState(String(initial.doctorSharePercent));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const p = Number(share);
    if (!Number.isFinite(p)) return setError("ডাক্তারের অংশ (%) সংখ্যা হতে হবে");
    setLoading(true);
    const r = await apiFetch("/api/v1/settings/commission", { method: "PATCH", body: { commissionOn, discountBorneBy, doctorSharePercent: p } });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    setSaved(true);
  }

  const doubleEffect = commissionOn === "net" && discountBorneBy !== "clinic";
  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-5 rounded-medium border border-default-200 bg-white p-5">
      <label className="flex flex-col gap-1 text-sm">
        কমিশন কিসের ওপর
        <select className={field} value={commissionOn} onChange={(e) => setCommissionOn(e.target.value)}>
          <option value="net">নিট (ডিসকাউন্টের পরের দাম)</option>
          <option value="gross">গ্রস (ডিসকাউন্টের আগের দাম)</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        ডিসকাউন্ট কে বহন করবে
        <select className={field} value={discountBorneBy} onChange={(e) => setBorne(e.target.value)}>
          <option value="clinic">ক্লিনিক</option>
          <option value="doctor">ডিসকাউন্ট-দেওয়া ডাক্তার (পুরোটা)</option>
          <option value="shared">ক্লিনিক ও ডাক্তার ভাগাভাগি</option>
        </select>
      </label>
      {discountBorneBy === "shared" ? (
        <Input label="ডাক্তারের অংশ (%)" value={share} onValueChange={setShare} inputMode="decimal" className="max-w-xs" />
      ) : null}
      {doubleEffect ? (
        <p className="rounded-medium border border-warning-300 bg-warning-50 p-3 text-xs text-warning-800">
          সতর্কতা: “নিট” কমিশনে ডিসকাউন্ট আগেই কমিশন কমায়, তার ওপর ডাক্তারের অংশও কাটলে ডিসকাউন্টের প্রভাব দুবার পড়ে। সাধারণত “গ্রস” + “ডাক্তার/ভাগাভাগি” অথবা “নিট” + “ক্লিনিক” ব্যবহার হয়।
        </p>
      ) : null}
      <p className="text-xs text-default-500">নীতি বদলালে আগের কমিশন বদলায় না; নতুন ইনভয়েস থেকে খাটবে। ডাক্তারের অংশ কাটা হয় ইনভয়েসে ডিসকাউন্ট-ডাক্তার হিসেবে নাম থাকা ডাক্তারের কমিশন/প্রাপ্য থেকে।</p>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-success">সংরক্ষণ হয়েছে।</p> : null}
      <div><Button type="submit" color="primary" isLoading={loading}>সংরক্ষণ</Button></div>
    </form>
  );
}
