"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa } from "@/lib/money.js";

const field = "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
const METHODS = [["cash", "নগদ"], ["bkash", "বিকাশ"], ["nagad", "নগদ (Nagad)"], ["bank", "ব্যাংক"], ["card", "কার্ড"]];

/** নতুন খরচ যোগ + ক্যাটাগরি সম্পাদনা। canManage=false হলে কিছুই দেখায় না */
export default function ExpenseManager({ categories, today, canManage }) {
  const router = useRouter();
  const [category, setCategory] = useState(categories[0] ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [catText, setCatText] = useState(categories.join("\n"));
  const [catMsg, setCatMsg] = useState("");

  if (!canManage) return null;

  async function add(e) {
    e.preventDefault();
    setError("");
    const paisa = takaToPaisa(amount);
    if (paisa === null || paisa <= 0) return setError("টাকার অঙ্ক ঠিক নয় (যেমন 1500 বা 1500.50)");
    setLoading(true);
    const r = await apiFetch("/api/v1/expenses", { method: "POST", body: { category, amount: paisa, method, date, note } });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    setAmount("");
    setNote("");
    router.refresh();
  }

  async function saveCats() {
    setCatMsg("");
    const list = catText.split("\n").map((s) => s.trim()).filter(Boolean);
    const r = await apiFetch("/api/v1/settings/accounts", { method: "PATCH", body: { expenseCategories: list } });
    if (!r.ok) return setCatMsg(r.error);
    setCatMsg("ক্যাটাগরি সংরক্ষণ হয়েছে।");
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <form onSubmit={add} className="grid gap-3 rounded-medium border border-default-200 bg-white p-4 sm:grid-cols-2">
        <h2 className="text-base font-semibold sm:col-span-2">নতুন খরচ</h2>
        <label className="flex flex-col gap-1 text-sm">ক্যাটাগরি
          <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <Input label="টাকা" value={amount} onValueChange={setAmount} inputMode="decimal" isRequired />
        <label className="flex flex-col gap-1 text-sm">তারিখ
          <input type="date" className={field} value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">পদ্ধতি
          <select className={field} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <Input label="নোট" value={note} onValueChange={setNote} className="sm:col-span-2" />
        {error ? <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p> : null}
        <div className="sm:col-span-2"><Button type="submit" color="primary" isLoading={loading}>খরচ যোগ করুন</Button></div>
      </form>

      <div className="flex flex-col gap-2 rounded-medium border border-default-200 bg-white p-4">
        <h2 className="text-base font-semibold">খরচের ক্যাটাগরি</h2>
        <p className="text-xs text-default-500">প্রতি লাইনে একটা। আগের খরচের নাম বদলায় না।</p>
        <textarea className={field} rows={7} value={catText} onChange={(e) => setCatText(e.target.value)} />
        <div className="flex items-center gap-3">
          <Button size="sm" variant="flat" onPress={saveCats}>সংরক্ষণ</Button>
          {catMsg ? <span className="text-xs text-default-600" role="status">{catMsg}</span> : null}
        </div>
      </div>
    </div>
  );
}
