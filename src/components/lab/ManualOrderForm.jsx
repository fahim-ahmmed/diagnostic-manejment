"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { formatAge } from "@/lib/patients/age.js";

const field =
  "w-full rounded-medium border border-default-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary";

// tests: [{ id, code, name }] (শুধু সক্রিয়)
export default function ManualOrderForm({ tests }) {
  const router = useRouter();
  const [patient, setPatient] = useState(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [testQ, setTestQ] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (patient || q.trim().length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      const r = await apiFetch(`/api/v1/patients?q=${encodeURIComponent(q.trim())}&limit=8`);
      if (alive) setResults(r.ok ? r.data.patients : []);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, patient]);

  const visible = useMemo(() => {
    const s = testQ.trim().toLowerCase();
    return (s ? tests.filter((t) => t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s)) : tests).slice(0, 80);
  }, [tests, testQ]);

  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!patient) return setError("রোগী বাছুন");
    if (selected.size === 0) return setError("অন্তত একটা টেস্ট বাছুন");
    setLoading(true);
    const r = await apiFetch("/api/v1/lab/orders", { method: "POST", body: { patientId: patient.id, testIds: [...selected] } });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    router.push("/dashboard/lab");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="rounded-medium border border-default-200 bg-white p-5">
        <h2 className="mb-3 text-base font-semibold">১. রোগী</h2>
        {patient ? (
          <div className="flex items-center justify-between rounded-medium bg-default-50 p-3 text-sm">
            <span>{patient.name} <span className="font-mono text-xs text-default-500">{patient.patientNo}</span> · {formatAge(patient.age, patient.ageUnit)}</span>
            <button type="button" className="text-primary hover:underline" onClick={() => { setPatient(null); setQ(""); }}>অন্য রোগী</button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <input type="search" className={field} placeholder="নাম, মোবাইল বা রোগী নম্বর" value={q} onChange={(e) => setQ(e.target.value)} />
            {results.length ? (
              <ul className="divide-y divide-default-100 rounded-medium border border-default-200">
                {results.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => setPatient(p)} className="flex w-full justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-default-50">
                      <span>{p.name} <span className="font-mono text-xs text-default-500">{p.patientNo}</span></span>
                      <span className="text-xs text-default-500">{formatAge(p.age, p.ageUnit)} · {p.phone || "-"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </section>

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">২. টেস্ট ({selected.size}টি)</h2>
          <input type="search" className="w-64 rounded-medium border border-default-200 px-3 py-2 text-sm" placeholder="নাম বা কোড" value={testQ} onChange={(e) => setTestQ(e.target.value)} />
        </div>
        <div className="max-h-72 overflow-auto rounded-medium border border-default-100">
          {visible.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center gap-3 border-b border-default-100 px-3 py-2 text-sm last:border-0 hover:bg-default-50">
              <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
              <span className="font-mono text-xs text-default-500">{t.code}</span>
              <span>{t.name}</span>
            </label>
          ))}
          {visible.length === 0 ? <p className="p-4 text-sm text-default-500">কোনো টেস্ট নেই।</p> : null}
        </div>
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>অর্ডার তৈরি করুন</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/lab")}>বাতিল</Button>
      </div>
    </form>
  );
}
