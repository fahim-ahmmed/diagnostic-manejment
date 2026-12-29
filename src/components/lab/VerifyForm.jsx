"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatVerifyCode } from "@/lib/lab/verify.js";
import { toBnDigits } from "@/lib/money.js";

export default function VerifyForm() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    const r = await apiFetch(`/api/v1/lab/verify?code=${encodeURIComponent(code)}`);
    setLoading(false);
    if (!r.ok) return setError(r.error);
    setResult(r.data);
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <form onSubmit={onSubmit} className="flex gap-3">
        <input
          className="w-full rounded-medium border border-default-200 bg-white px-3 py-2 font-mono text-sm uppercase outline-none focus:border-primary"
          placeholder="ABCD-2345"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button type="submit" color="primary" isLoading={loading}>যাচাই</Button>
      </form>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {result ? (
        <div className="rounded-medium border border-default-200 bg-white p-4 text-sm">
          <p className="font-semibold text-success">✓ এই ক্লিনিকের অনুমোদিত রিপোর্ট</p>
          <p className="mt-2">রোগী: <b>{result.order?.patient?.name}</b> ({result.order?.patient?.patientNo})</p>
          <p>টেস্ট: {result.version.snapshot?.testName}</p>
          <p>সংস্করণ: {toBnDigits(result.version.version)} · অনুমোদন: {result.version.approvedByName}</p>
          <p>কোড: <span className="font-mono">{formatVerifyCode(result.version.verifyCode)}</span></p>
          {!result.isLatest ? (
            <p className="mt-2 rounded-medium bg-warning-50 p-2 text-warning-800">সতর্কতা: এটা পুরনো সংস্করণ, পরে সংশোধিত রিপোর্ট অনুমোদিত হয়েছে।</p>
          ) : null}
          <Link href={`/dashboard/lab/orders/${result.order?.id}`} className="mt-3 inline-block text-primary hover:underline">অর্ডার দেখুন</Link>
        </div>
      ) : null}
    </div>
  );
}
