"use client";
import { useState } from "react";
import { Button, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { ROLE_LABELS } from "@/lib/permissions.js";
import { COPY_LAYOUTS, COPY_LAYOUT_LABELS, PRINT_COPY_TYPES, COPY_LABELS_DEFAULT } from "@/lib/billing/constants.js";
import { fromBnDigits } from "@/lib/money.js";

const field = "w-28 rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
// ডিসকাউন্ট দেওয়ার মতো রোল (Super Admin ক্লিনিকের কর্মী নয়)
const ROLE_KEYS = ["clinic_admin", "receptionist", "cashier", "accountant", "doctor", "lab_tech", "nurse"];

export default function BillingSettingsForm({ initial }) {
  const [requireDoctor, setRequireDoctor] = useState(initial.requireDiscountDoctor);
  const [maxPercent, setMaxPercent] = useState(String(initial.maxDiscountPercent));
  const [roleLimits, setRoleLimits] = useState(() =>
    Object.fromEntries(ROLE_KEYS.map((r) => [r, initial.maxPercentByRole?.[r] === undefined ? "" : String(initial.maxPercentByRole[r])]))
  );
  const [approval, setApproval] = useState(initial.approvalRoles);
  const [copies, setCopies] = useState(initial.printCopies);
  const [layout, setLayout] = useState(initial.copyLayout);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = (list, setList, v) => setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const num = (s) => Number(fromBnDigits(String(s).trim()));

  async function save(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const maxPercentByRole = {};
    for (const r of ROLE_KEYS) {
      if (roleLimits[r].trim() === "") continue; // ফাঁকা = এই রোলে ডিসকাউন্ট নেই (০)
      const n = num(roleLimits[r]);
      if (!Number.isFinite(n)) return setError(`${ROLE_LABELS[r]} এর সীমা সংখ্যায় দিন`);
      maxPercentByRole[r] = n;
    }
    const max = num(maxPercent);
    if (!Number.isFinite(max)) return setError("সর্বোচ্চ ডিসকাউন্ট সংখ্যায় দিন");
    setBusy(true);
    const r = await apiFetch("/api/v1/settings/billing", {
      method: "PATCH",
      body: {
        requireDiscountDoctor: requireDoctor,
        maxDiscountPercent: max,
        maxPercentByRole,
        approvalRoles: approval,
        printCopies: PRINT_COPY_TYPES.filter((c) => copies.includes(c)),
        copyLayout: layout,
      },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSaved(true);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
        <h2 className="font-semibold">ডিসকাউন্ট নীতি</h2>
        <Switch isSelected={requireDoctor} onValueChange={setRequireDoctor}>ডিসকাউন্ট দিলে ডাক্তার বাছাই বাধ্যতামূলক</Switch>
        <label className="flex items-center gap-3 text-sm">
          <span className="w-64">সর্বোচ্চ ডিসকাউন্ট % (সবার জন্য সীমা)</span>
          <input className={field} value={maxPercent} onChange={(e) => setMaxPercent(e.target.value)} inputMode="decimal" />
        </label>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">রোল অনুযায়ী সীমা (%) — ফাঁকা মানে ডিসকাউন্ট দিতে পারবে না</p>
          <div className="grid gap-2 md:grid-cols-2">
            {ROLE_KEYS.map((r) => (
              <label key={r} className="flex items-center justify-between gap-3 text-sm">
                <span>{ROLE_LABELS[r]}</span>
                <input className={field} value={roleLimits[r]} onChange={(e) => setRoleLimits((s) => ({ ...s, [r]: e.target.value }))} inputMode="decimal" aria-label={`${ROLE_LABELS[r]} এর সীমা`} />
              </label>
            ))}
          </div>
          <p className="text-xs text-default-500">কার্যকর সীমা = সর্বোচ্চ % ও রোলের সীমার মধ্যে ছোটটি। বাড়তি ডিসকাউন্ট শুধু নিচের অনুমোদনকারী রোল দিতে পারে (অনুমোদনকারী হিসেবে তার নাম ইনভয়েসে থাকে)। ডিসকাউন্ট দিতে রোলের billing.discount অনুমতিও লাগে।</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">সীমার ওপরে ডিসকাউন্ট অনুমোদন করতে পারে</p>
          <div className="flex flex-wrap gap-4 text-sm">
            {ROLE_KEYS.map((r) => (
              <label key={r} className="flex items-center gap-2"><input type="checkbox" checked={approval.includes(r)} onChange={() => toggle(approval, setApproval, r)} />{ROLE_LABELS[r]}</label>
            ))}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
        <h2 className="font-semibold">প্রিন্ট</h2>
        <div className="flex flex-wrap gap-6 text-sm">
          {PRINT_COPY_TYPES.map((c) => (
            <label key={c} className="flex items-center gap-2"><input type="checkbox" checked={copies.includes(c)} onChange={() => toggle(copies, setCopies, c)} />{COPY_LABELS_DEFAULT[c]} ছাপুন</label>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <span className="w-64">কপির সাজানো</span>
          <select className="rounded-medium border border-default-200 bg-white px-3 py-2" value={layout} onChange={(e) => setLayout(e.target.value)}>
            {COPY_LAYOUTS.map((l) => <option key={l} value={l}>{COPY_LAYOUT_LABELS[l]}</option>)}
          </select>
        </label>
        <p className="text-xs text-default-500">থার্মাল (৮০/৫৮ মিমি) কাগজে কপিগুলো সবসময় একটার পর একটা ছাপা হয়।</p>
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-success-700">সেভ হয়েছে।</p> : null}
      <div><Button type="submit" color="primary" isLoading={busy}>সেভ করুন</Button></div>
    </form>
  );
}
