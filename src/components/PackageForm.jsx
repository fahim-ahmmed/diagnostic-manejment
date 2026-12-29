"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Switch } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { takaToPaisa, paisaToTakaString, formatBDT } from "@/lib/money.js";

// tests: [{ id, code, name, price, active }]
export default function PackageForm({ pkg = null, tests = [] }) {
  const router = useRouter();
  const isEdit = !!pkg;

  const [name, setName] = useState(pkg?.name ?? "");
  const [description, setDescription] = useState(pkg?.description ?? "");
  const [price, setPrice] = useState(paisaToTakaString(pkg?.price ?? 0));
  const [active, setActive] = useState(pkg?.active ?? true);
  const [selected, setSelected] = useState(new Set(pkg?.testIds ?? []));
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const byId = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests]);
  const individualTotal = useMemo(
    () => [...selected].reduce((sum, id) => sum + (byId.get(id)?.price ?? 0), 0),
    [selected, byId]
  );
  const packagePaisa = takaToPaisa(price === "" ? "0" : price);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? tests.filter((t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q))
      : tests;
    return list.slice(0, 100);
  }, [tests, search]);

  function toggle(id) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (packagePaisa === null) {
      setError("প্যাকেজের দাম ঠিক নয়");
      return;
    }
    if (selected.size === 0) {
      setError("অন্তত একটা টেস্ট বাছুন");
      return;
    }
    setLoading(true);
    const r = await apiFetch(isEdit ? `/api/v1/packages/${pkg.id}` : "/api/v1/packages", {
      method: isEdit ? "PATCH" : "POST",
      body: { name, description, price: packagePaisa, active, testIds: [...selected] },
    });
    setLoading(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    router.push("/dashboard/packages");
    router.refresh();
  }

  const saving = packagePaisa === null ? null : individualTotal - packagePaisa;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-medium border border-default-200 bg-white p-5 md:grid-cols-2">
        <Input label="প্যাকেজের নাম" value={name} onValueChange={setName} isRequired />
        <Input label="প্যাকেজের দাম (টাকা)" value={price} onValueChange={setPrice} inputMode="decimal" isRequired />
        <Input label="বিবরণ (ঐচ্ছিক)" value={description} onValueChange={setDescription} className="md:col-span-2" />
        <div className="md:col-span-2">
          <Switch isSelected={active} onValueChange={setActive}>সক্রিয়</Switch>
        </div>
      </section>

      <section className="rounded-medium border border-default-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">টেস্ট বাছুন ({selected.size}টি)</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম বা কোড দিয়ে খুঁজুন"
            className="w-64 rounded-medium border border-default-200 px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>

        <div className="max-h-80 overflow-auto rounded-medium border border-default-100">
          {visible.length === 0 ? (
            <p className="p-4 text-sm text-default-500">কোনো টেস্ট পাওয়া যায়নি।</p>
          ) : (
            visible.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-3 border-b border-default-100 px-3 py-2 text-sm last:border-0 hover:bg-default-50">
                <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
                <span className="font-mono text-xs text-default-500">{t.code}</span>
                <span className="flex-1">{t.name}{t.active ? "" : " (নিষ্ক্রিয়)"}</span>
                <span className="text-default-600">{formatBDT(t.price)}</span>
              </label>
            ))
          )}
        </div>
        {tests.length > 100 && !search ? (
          <p className="mt-2 text-xs text-default-500">প্রথম ১০০টি দেখানো হচ্ছে, বাকিগুলো খুঁজতে সার্চ করুন।</p>
        ) : null}

        <div className="mt-4 grid gap-2 rounded-medium bg-default-50 p-3 text-sm sm:grid-cols-3">
          <p>আলাদা কিনলে মোট: <b>{formatBDT(individualTotal)}</b></p>
          <p>প্যাকেজ দাম: <b>{packagePaisa === null ? "-" : formatBDT(packagePaisa)}</b></p>
          <p>
            রোগীর সাশ্রয়:{" "}
            <b className={saving !== null && saving < 0 ? "text-danger" : "text-success"}>
              {saving === null ? "-" : formatBDT(saving)}
            </b>
          </p>
          {saving !== null && saving < 0 ? (
            <p className="text-danger sm:col-span-3">সতর্কতা: প্যাকেজের দাম আলাদা কেনার চেয়ে বেশি।</p>
          ) : null}
        </div>
      </section>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3">
        <Button type="submit" color="primary" isLoading={loading}>{isEdit ? "পরিবর্তন সেভ করুন" : "প্যাকেজ তৈরি করুন"}</Button>
        <Button type="button" variant="flat" onPress={() => router.push("/dashboard/packages")}>বাতিল</Button>
      </div>
    </form>
  );
}
