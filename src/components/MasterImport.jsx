"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";

export default function MasterImport() {
  const router = useRouter();
  const [masters, setMasters] = useState(null);
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let alive = true;
    apiFetch("/api/v1/master-tests").then((r) => {
      if (!alive) return;
      if (r.ok) setMasters(r.data.masterTests);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, []);

  const categories = useMemo(() => {
    const map = new Map();
    for (const m of masters ?? []) map.set(m.category, (map.get(m.category) || 0) + 1);
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [masters]);

  async function copy(body) {
    setLoading(true);
    setError("");
    setResult(null);
    const r = await apiFetch("/api/v1/tests/import-master", { method: "POST", body });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setResult(r.data);
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
      <div>
        <h2 className="text-base font-semibold">মাস্টার তালিকা থেকে কপি</h2>
        <p className="mt-1 text-sm text-default-500">
          সিস্টেমের তৈরি টেস্ট তালিকা থেকে আপনার ক্লিনিকে কপি করুন। কপি হওয়া টেস্ট <b>নিষ্ক্রিয়</b> অবস্থায় আসে। নিজের দাম বসিয়ে
          চালু করুন, যে টেস্ট লাগবে না সেটা নিষ্ক্রিয়ই রেখে দিন। আগে থেকে থাকা টেস্ট বদলাবে না।
        </p>
      </div>

      {masters === null && !error ? <p className="text-sm text-default-500">লোড হচ্ছে…</p> : null}
      {masters && masters.length === 0 ? (
        <p className="text-sm text-default-500">মাস্টার তালিকা এখনো খালি।</p>
      ) : null}

      {masters && masters.length > 0 ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">ক্যাটাগরি</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-medium border border-default-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">ক্যাটাগরি বাছুন</option>
              {categories.map(([c, n]) => (
                <option key={c} value={c}>{c} ({n})</option>
              ))}
            </select>
          </label>
          <Button variant="flat" isDisabled={!category} isLoading={loading} onPress={() => copy({ category })}>
            এই ক্যাটাগরি কপি করুন
          </Button>
          <Button variant="flat" isLoading={loading} onPress={() => copy({ all: true })}>
            সব ({masters.length}টি) কপি করুন
          </Button>
        </div>
      ) : null}

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {result ? (
        <p className="rounded-medium bg-success-50 p-3 text-sm text-success-800">
          {result.matched}টির মধ্যে নতুন কপি <b>{result.created}</b>, আগে থেকেই ছিল {result.skipped}।
        </p>
      ) : null}
    </section>
  );
}
