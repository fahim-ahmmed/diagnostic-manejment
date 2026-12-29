"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, takaToPaisa } from "@/lib/money.js";

const field = "rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

function Row({ date, row, canReopen }) {
  const router = useRouter();
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const c = row.closing;
  const closed = c?.status === "closed";

  const countedPaisa = takaToPaisa(counted === "" ? "x" : counted);
  const liveDiff = countedPaisa === null ? null : countedPaisa - row.expected;

  async function close() {
    setError("");
    if (countedPaisa === null) return setError("গণনা করা নগদের অঙ্ক ঠিক নয়");
    if (liveDiff !== 0 && !note.trim()) return setError("পার্থক্য আছে, কারণ লিখুন");
    if (!window.confirm(`${row.label}: ক্লোজ করবেন? প্রত্যাশিত ${formatBDT(row.expected)}, গণনা ${formatBDT(countedPaisa)}।`)) return;
    setBusy(true);
    const r = await apiFetch("/api/v1/cash-closings", { method: "POST", body: { date, counterId: row.counterId, counted: countedPaisa, note } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  async function reopen() {
    setError("");
    if (reason.trim().length < 5) return setError("কারণ লিখুন (কমপক্ষে ৫ অক্ষর)");
    setBusy(true);
    const r = await apiFetch(`/api/v1/cash-closings/${c.id}/reopen`, { method: "POST", body: { reason } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <div className="rounded-medium border border-default-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold">{row.label}</h3>
        <span className="text-xs text-default-500">{row.count}টি নগদ লেনদেন</span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div><dt className="text-default-500">নগদ প্রাপ্তি</dt><dd>{formatBDT(row.cashIn)}</dd></div>
        <div><dt className="text-default-500">নগদ রিফান্ড</dt><dd>{formatBDT(row.cashRefund)}</dd></div>
        <div><dt className="text-default-500">প্রত্যাশিত নগদ</dt><dd className="font-semibold">{formatBDT(row.expected)}</dd></div>
        {closed ? (
          <div>
            <dt className="text-default-500">গণনা করা</dt>
            <dd className="font-semibold">{formatBDT(c.counted)}</dd>
          </div>
        ) : null}
      </dl>

      {closed ? (
        <div className="mt-3 text-sm">
          <p className={c.difference === 0 ? "text-success" : "font-medium text-danger"}>
            {c.difference === 0 ? "মিলেছে ✓" : `পার্থক্য: ${formatBDT(c.difference)} (${c.difference < 0 ? "ঘাটতি" : "বাড়তি"})`}
          </p>
          {c.note ? <p className="text-default-600">কারণ/নোট: {c.note}</p> : null}
          <p className="text-xs text-default-500">বন্ধ করেছেন: {c.byName}</p>
          {canReopen ? (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <input className={`${field} min-w-[220px] flex-1`} placeholder="খোলার কারণ (আবশ্যক)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button size="sm" variant="flat" color="warning" onPress={reopen} isLoading={busy}>আবার খুলুন</Button>
            </div>
          ) : <p className="mt-1 text-xs text-default-500">দিন লক করা; শুধু অ্যাডমিন কারণসহ খুলতে পারেন।</p>}
        </div>
      ) : row.canClose ? (
        <div className="mt-3 flex flex-wrap items-end gap-3 text-sm">
          {c?.status === "reopened" ? <p className="w-full text-warning-700">এই কাউন্টার আবার খোলা হয়েছে; নতুন করে গণনা দিন।</p> : null}
          <label className="flex flex-col gap-1">গণনা করা নগদ (টাকা)
            <input className={field} inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
          </label>
          {liveDiff !== null ? (
            <span className={liveDiff === 0 ? "text-success" : "font-medium text-danger"}>
              {liveDiff === 0 ? "মিলেছে ✓" : `পার্থক্য ${formatBDT(liveDiff)}`}
            </span>
          ) : null}
          <label className="flex min-w-[220px] flex-1 flex-col gap-1">নোট {liveDiff ? "(পার্থক্যের কারণ আবশ্যক)" : "(ঐচ্ছিক)"}
            <input className={field} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button color="primary" onPress={close} isLoading={busy}>ক্লোজ করুন</Button>
        </div>
      ) : <p className="mt-3 text-xs text-default-500">আপনি শুধু নিজের নেওয়া নগদের কাউন্টার ক্লোজ করতে পারেন।</p>}
      {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
    </div>
  );
}

export default function CashClosingPanel({ date, rows, canReopen }) {
  if (rows.length === 0) return <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">এই দিনে কোনো নগদ লেনদেন নেই।</p>;
  return <div className="flex flex-col gap-4">{rows.map((r) => <Row key={r.counterId} date={date} row={r} canReopen={canReopen} />)}</div>;
}
