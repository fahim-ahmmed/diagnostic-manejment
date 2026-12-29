"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";

const field = "rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
const METHODS = [["cash", "নগদ"], ["bkash", "বিকাশ"], ["nagad", "নগদ (Nagad)"], ["bank", "ব্যাংক"], ["card", "কার্ড"]];

/**
 * due: [{id, invoiceNo, date, base, grossAmount, discountDeduction, adjustment, net}]
 * recoveries: [{commissionId, recoveryId, kind, amount, invoiceNo, date}]
 * (net/amount সার্ভারে হিসাব করা; সার্ভার আবার যাচাই করে, তাই এখানের যোগফল শুধু দেখানোর জন্য)
 */
export default function PayoutForm({ referrerId, referrerName, due, recoveries }) {
  const router = useRouter();
  const [sel, setSel] = useState(() => new Set());
  const [recSel, setRecSel] = useState(() => new Set(recoveries.map((r) => r.recoveryId))); // ডিফল্টে কর্তন সহ
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const gross = useMemo(() => due.filter((d) => sel.has(d.id)).reduce((a, d) => a + d.net, 0), [due, sel]);
  const ded = useMemo(() => recoveries.filter((r) => recSel.has(r.recoveryId)).reduce((a, r) => a + r.amount, 0), [recoveries, recSel]);
  const net = gross - ded;

  const toggle = (set, setSet, id) => {
    const n = new Set(set);
    n.has(id) ? n.delete(id) : n.add(id);
    setSet(n);
  };

  async function submit() {
    setError("");
    if (sel.size === 0) return setError("অন্তত একটা কমিশন বাছুন");
    if (net <= 0) return setError("নেট পরিশোধযোগ্য অঙ্ক শূন্যের বেশি হতে হবে");
    if (!window.confirm(`${referrerName} কে ${formatBDT(net)} পরিশোধ করা হচ্ছে। নিশ্চিত?`)) return;
    setLoading(true);
    const r = await apiFetch("/api/v1/commissions/payouts", {
      method: "POST",
      body: {
        referrerId,
        commissionIds: [...sel],
        recoveries: recoveries.filter((x) => recSel.has(x.recoveryId)).map((x) => ({ commissionId: x.commissionId, recoveryId: x.recoveryId })),
        amount: net,
        method,
        note,
      },
    });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    router.push(`/dashboard/referral/payouts?referrerId=${referrerId}`);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-default-200 bg-default-50 text-default-600">
            <tr>
              <th className="px-3 py-3">
                <input type="checkbox" aria-label="সব বাছুন" checked={sel.size === due.length && due.length > 0} onChange={(e) => setSel(e.target.checked ? new Set(due.map((d) => d.id)) : new Set())} />
              </th>
              <th className="px-3 py-3 font-medium">তারিখ</th>
              <th className="px-3 py-3 font-medium">ইনভয়েস</th>
              <th className="px-3 py-3 font-medium">কমিশন</th>
              <th className="px-3 py-3 font-medium">ডিসকাউন্ট কর্তন</th>
              <th className="px-3 py-3 font-medium">সমন্বয়</th>
              <th className="px-3 py-3 font-medium">নেট</th>
            </tr>
          </thead>
          <tbody>
            {due.map((d) => (
              <tr key={d.id} className="border-b border-default-100 last:border-0">
                <td className="px-3 py-2"><input type="checkbox" checked={sel.has(d.id)} onChange={() => toggle(sel, setSel, d.id)} aria-label={`বাছুন ${d.invoiceNo}`} /></td>
                <td className="px-3 py-2">{formatDateBn(d.date)}</td>
                <td className="px-3 py-2 font-mono text-xs">{d.invoiceNo}</td>
                <td className="px-3 py-2">{formatBDT(d.grossAmount)}</td>
                <td className="px-3 py-2">{d.discountDeduction ? `− ${formatBDT(d.discountDeduction)}` : "-"}</td>
                <td className="px-3 py-2">{d.adjustment ? formatBDT(d.adjustment) : "-"}</td>
                <td className={`px-3 py-2 font-medium ${d.net < 0 ? "text-danger" : ""}`}>{formatBDT(d.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {recoveries.length ? (
        <div className="rounded-medium border border-warning-300 bg-warning-50 p-4 text-sm">
          <p className="mb-2 font-medium">কর্তনযোগ্য (নেট থেকে বাদ যাবে)</p>
          {recoveries.map((r) => (
            <label key={r.recoveryId} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={recSel.has(r.recoveryId)} onChange={() => toggle(recSel, setRecSel, r.recoveryId)} />
              <span>
                {r.kind === "clawback" ? "ফেরতযোগ্য (বাতিল/রিফান্ড)" : "ডিসকাউন্টের ডাক্তার-অংশ"} · {r.invoiceNo} · {formatDateBn(r.date)} · <b>− {formatBDT(r.amount)}</b>
              </span>
            </label>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-4 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <div>বাছা: {toBnDigits(sel.size)}টি · কমিশন {formatBDT(gross)} − কর্তন {formatBDT(ded)}</div>
        <div className="text-lg font-semibold">নেট পরিশোধ: {formatBDT(net)}</div>
        <label className="flex flex-col gap-1">পদ্ধতি
          <select className={field} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-1 flex-col gap-1">নোট
          <input className={field} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <Button color="primary" onPress={submit} isLoading={loading}>পেআউট রেকর্ড করুন</Button>
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
