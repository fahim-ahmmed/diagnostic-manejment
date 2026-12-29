"use client";
import { useState } from "react";
import { Button, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";

export default function LabSettingsForm({ initial }) {
  const [s, setS] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setLoading(true);
    const r = await apiFetch("/api/v1/settings/lab", { method: "PATCH", body: s });
    setLoading(false);
    if (!r.ok) setError(r.error);
    else setSaved(true);
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
        <div>
          <Switch isSelected={!!s.requireSeparateApprover} onValueChange={set("requireSeparateApprover")}>অনুমোদনকারী আলাদা ব্যক্তি হতে হবে</Switch>
          <p className="mt-1 pl-12 text-xs text-default-500">যিনি ফলাফল লিখেছেন তিনি নিজে অনুমোদন করতে পারবেন না। ছোট ক্লিনিকে একজনই সব করলে বন্ধ রাখুন।</p>
        </div>
        <div>
          <Switch isSelected={!!s.blockReportIfDue} onValueChange={set("blockReportIfDue")}>বাকি থাকলে রিপোর্ট দেওয়ার আগে নিশ্চিতকরণ চাও</Switch>
          <p className="mt-1 pl-12 text-xs text-default-500">ইনভয়েসে বাকি থাকলে লাল সতর্কতা দেখায় এবং “বাকি থাকা সত্ত্বেও দিচ্ছি” টিক দিতে হয়। (বিলিং মডিউল লাগে)</p>
        </div>
        <div>
          <Switch isSelected={!!s.allowManualOrders} onValueChange={set("allowManualOrders")}>ইনভয়েস ছাড়া হাতে অর্ডার অনুমোদন</Switch>
          <p className="mt-1 pl-12 text-xs text-default-500">বাইরের নমুনা বা বিলিং চালুর আগে কাজে লাগে। বিলিং চালু হলে বন্ধ রাখাই নিরাপদ, নইলে বিল ছাড়া টেস্ট হতে পারে।</p>
        </div>
      </section>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-success">সেভ হয়েছে।</p> : null}
      <div><Button type="submit" color="primary" isLoading={loading}>সেভ করুন</Button></div>
    </form>
  );
}
