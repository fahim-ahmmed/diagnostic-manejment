"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";

export default function OtRowActions({ id, status }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function setStatus(next) {
    setErr("");
    setBusy(true);
    const r = await apiFetch(`/api/v1/ot/${id}`, { method: "PATCH", body: { status: next } });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap justify-end gap-1">
      {status === "scheduled" ? (
        <>
          <Button size="sm" variant="flat" color="primary" isLoading={busy} onPress={() => setStatus("in_progress")}>শুরু</Button>
          <Button size="sm" variant="flat" color="danger" isLoading={busy} onPress={() => setStatus("cancelled")}>বাতিল</Button>
        </>
      ) : null}
      {status === "in_progress" ? (
        <Button size="sm" variant="flat" color="success" isLoading={busy} onPress={() => setStatus("completed")}>সম্পন্ন</Button>
      ) : null}
      {err ? <span role="alert" className="text-xs text-danger">{err}</span> : null}
    </div>
  );
}
