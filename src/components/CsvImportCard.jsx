"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { parseTestsCsv, TEMPLATE_CSV } from "@/lib/catalog/tests-csv.js";
import { formatBDT } from "@/lib/money.js";

// ক্লিনিকের টেস্ট ও সুপার-অ্যাডমিনের মাস্টার টেস্ট, দুই জায়গাতেই এই কার্ড
export default function CsvImportCard({ endpoint, title, description, exportUrl = null }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const preview = useMemo(() => (text.trim() ? parseTestsCsv(text) : null), [text]);
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + TEMPLATE_CSV)}`;

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setError("");
    setText(await file.text());
  }

  async function onImport() {
    setLoading(true);
    setError("");
    setResult(null);
    const r = await apiFetch(endpoint, { method: "POST", body: { csv: text } });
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
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-default-500">{description}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <a href={templateHref} download="tests-template.csv" className="text-primary hover:underline">
          টেমপ্লেট ডাউনলোড
        </a>
        {exportUrl ? (
          <a href={exportUrl} className="text-primary hover:underline">বর্তমান তালিকা এক্সপোর্ট (CSV)</a>
        ) : null}
        <span className="text-default-500">Excel এ “Save As → CSV UTF-8” দিয়ে সেভ করুন</span>
      </div>

      <div className="flex flex-col gap-2">
        <input type="file" accept=".csv,text/csv,text/plain" onChange={onFile} className="text-sm" />
        {fileName ? <span className="text-xs text-default-500">{fileName}</span> : null}
        <textarea
          rows={5}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResult(null);
          }}
          placeholder="অথবা এখানে CSV টেক্সট পেস্ট করুন"
          className="w-full rounded-medium border border-default-200 p-3 font-mono text-xs outline-none focus:border-primary"
        />
      </div>

      {preview ? (
        <div className="flex flex-col gap-3 text-sm">
          <p>
            মোট সারি <b>{preview.total}</b> · বৈধ <b className="text-success">{preview.rows.length}</b> · ত্রুটি{" "}
            <b className={preview.errors.length ? "text-danger" : ""}>{preview.errors.length}</b>
          </p>
          {preview.errors.length ? (
            <ul className="max-h-40 list-disc overflow-auto pl-5 text-danger">
              {preview.errors.slice(0, 20).map((er, i) => (
                <li key={i}>{er.row ? `সারি ${er.row}: ` : ""}{er.message}</li>
              ))}
              {preview.errors.length > 20 ? <li>…আরও {preview.errors.length - 20}টি</li> : null}
            </ul>
          ) : null}
          {preview.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-default-500">
                  <tr><th className="py-1 pr-3">কোড</th><th className="pr-3">নাম</th><th className="pr-3">ক্যাটাগরি</th><th>দাম</th></tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 5).map((r) => (
                    <tr key={r.code} className="border-t border-default-100">
                      <td className="py-1 pr-3 font-mono">{r.code}</td>
                      <td className="pr-3">{r.name}</td>
                      <td className="pr-3">{r.category}</td>
                      <td>{formatBDT(r.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 5 ? <p className="mt-1 text-xs text-default-500">…প্রথম ৫টি দেখানো হলো</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {result ? (
        <p className="rounded-medium bg-success-50 p-3 text-sm text-success-800">
          ইমপোর্ট শেষ: নতুন <b>{result.created}</b>, আপডেট <b>{result.updated}</b>, বাদ {result.skipped}।
        </p>
      ) : null}

      <div>
        <Button color="primary" onPress={onImport} isLoading={loading} isDisabled={!preview?.rows.length}>
          {preview?.rows.length ? `${preview.rows.length}টি ইমপোর্ট করুন` : "ইমপোর্ট করুন"}
        </Button>
        <p className="mt-2 text-xs text-default-500">
          একই কোড আগে থেকে থাকলে সেই টেস্টের তথ্য ও দাম আপডেট হবে (এভাবেই একসাথে দাম বদলানো যায়)। ত্রুটিওয়ালা সারি বাদ যাবে।
        </p>
      </div>
    </section>
  );
}
