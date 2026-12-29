"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, takaToPaisa, toBnDigits } from "@/lib/money.js";
import { BED_STATUS_LABELS, BED_TYPE_LABELS, WARD_TYPE_LABELS } from "@/lib/inpatient/constants.js";

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15";

export default function WardBedManager({ wards = [], beds = [], canManage = false }) {
  const router = useRouter();
  const [tab, setTab] = useState("cabin"); // cabin | ward

  // Cabin setup state (1-step cabin creator: Floor + Cabin/Room No + Type + Rent)
  const [cabFloor, setCabFloor] = useState("৩য় তলা");
  const [cabNumber, setCabNumber] = useState("");
  const [cabType, setCabType] = useState("cabin"); // cabin | ac_cabin
  const [cabRent, setCabRent] = useState("");
  const [cabBusy, setCabBusy] = useState(false);
  const [cabMsg, setCabMsg] = useState("");
  const [cabErr, setCabErr] = useState("");

  // Ward/Room setup state (Floor + Room/Ward Name + Ward Type + Bed Count + Rent per Bed)
  const [wName, setWName] = useState("");
  const [wFloor, setWFloor] = useState("২য় তলা");
  const [wType, setWType] = useState("general");
  const [wBedCount, setWBedCount] = useState("4");
  const [wBedPrefix, setWBedPrefix] = useState("বেড-");
  const [wRent, setWRent] = useState("");
  const [wBusy, setWBusy] = useState(false);
  const [wMsg, setWMsg] = useState("");
  const [wErr, setWErr] = useState("");

  // Add single bed to existing ward
  const [addWardId, setAddWardId] = useState(wards.find((w) => w.type !== "cabin")?.id || wards[0]?.id || "");
  const [addBedNo, setAddBedNo] = useState("");
  const [addBedRent, setAddBedRent] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  const [rowBusy, setRowBusy] = useState("");

  const wardById = Object.fromEntries(wards.map((w) => [w.id, w]));
  const cabinBeds = beds.filter((b) => b.type === "cabin" || b.type === "ac_cabin" || wardById[b.wardId]?.type === "cabin");
  const wardBeds = beds.filter((b) => !cabinBeds.includes(b));

  async function onAddCabin(e) {
    e.preventDefault();
    setCabErr("");
    setCabMsg("");
    const paisa = takaToPaisa(cabRent === "" ? "0" : cabRent);
    if (paisa === null || paisa <= 0) return setCabErr("কেবিনের দৈনিক ভাড়া (টাকা) দিন");
    if (!cabNumber.trim()) return setCabErr("কেবিন / রুম নম্বর দিন");

    setCabBusy(true);
    try {
      const floorText = cabFloor.trim() || "কেবিন ফ্লোর";
      const blockName = `কেবিন ব্লক (${floorText})`;
      let targetWard = wards.find((w) => w.type === "cabin" && (w.floor || "").trim() === floorText);
      if (!targetWard) {
        const wr = await apiFetch("/api/v1/inpatient/wards", {
          method: "POST",
          body: { name: blockName, floor: floorText, type: "cabin" },
        });
        if (!wr.ok) {
          setCabBusy(false);
          return setCabErr(wr.error);
        }
        targetWard = wr.data.ward;
      }

      const br = await apiFetch("/api/v1/inpatient/beds", {
        method: "POST",
        body: {
          wardId: targetWard.id,
          number: cabNumber.trim(),
          type: cabType,
          dailyCharge: paisa,
        },
      });
      setCabBusy(false);
      if (!br.ok) return setCabErr(br.error);
      setCabNumber("");
      setCabRent("");
      setCabMsg(`✓ কেবিন ${cabNumber.trim()} (${floorText}) যুক্ত হয়েছে!`);
      router.refresh();
    } catch {
      setCabBusy(false);
      setCabErr("কেবিন যোগ করা যায়নি");
    }
  }

  async function onAddWardWithBeds(e) {
    e.preventDefault();
    setWErr("");
    setWMsg("");
    const paisa = takaToPaisa(wRent === "" ? "0" : wRent);
    if (paisa === null || paisa <= 0) return setWErr("প্রতি বেডের দৈনিক ভাড়া (টাকা) দিন");
    const count = Math.max(1, Math.min(30, Number(wBedCount) || 1));
    if (!wName.trim()) return setWErr("রুম / ওয়ার্ডের নাম দিন");

    setWBusy(true);
    const wr = await apiFetch("/api/v1/inpatient/wards", {
      method: "POST",
      body: { name: wName.trim(), floor: wFloor.trim(), type: wType },
    });
    if (!wr.ok) {
      setWBusy(false);
      return setWErr(wr.error);
    }
    const newWard = wr.data.ward;
    let created = 0;
    for (let i = 1; i <= count; i++) {
      const br = await apiFetch("/api/v1/inpatient/beds", {
        method: "POST",
        body: {
          wardId: newWard.id,
          number: `${wBedPrefix.trim()}${i}`,
          type: wType === "icu" ? "icu" : wType === "nicu" ? "nicu" : "general",
          dailyCharge: paisa,
        },
      });
      if (br.ok) created++;
    }
    setWBusy(false);
    setWName("");
    setWRent("");
    setWMsg(`✓ ${newWard.name} (${wFloor.trim()}) এবং ${toBnDigits(created)}টি বেড তৈরি হয়েছে!`);
    router.refresh();
  }

  async function onAddSingleBed(e) {
    e.preventDefault();
    setWErr("");
    const paisa = takaToPaisa(addBedRent === "" ? "0" : addBedRent);
    if (!addWardId) return setWErr("রুম / ওয়ার্ড বাছাই করুন");
    if (!addBedNo.trim()) return setWErr("বেড নম্বর দিন");
    if (paisa === null || paisa <= 0) return setWErr("বেডের ভাড়া দিন");
    setAddBusy(true);
    const br = await apiFetch("/api/v1/inpatient/beds", {
      method: "POST",
      body: { wardId: addWardId, number: addBedNo.trim(), type: "general", dailyCharge: paisa },
    });
    setAddBusy(false);
    if (!br.ok) return setWErr(br.error);
    setAddBedNo("");
    setAddBedRent("");
    router.refresh();
  }

  async function setBedStatus(bedId, status) {
    setRowBusy(bedId);
    const r = await apiFetch(`/api/v1/inpatient/beds/${bedId}`, { method: "PATCH", body: { status } });
    setRowBusy("");
    if (!r.ok) setWErr(r.error);
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {canManage ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {/* ট্যাব বাটন: কেবিন সেটআপ vs ওয়ার্ড ও রুমের বেড সেটআপ */}
          <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-4">
            <button
              type="button"
              onClick={() => setTab("cabin")}
              className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                tab === "cabin"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              কেবিন সেটআপ (AC / Non-AC)
            </button>
            <button
              type="button"
              onClick={() => setTab("ward")}
              className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                tab === "ward"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              ওয়ার্ড / রুম ও বেড সেটআপ
            </button>
          </div>

          {tab === "cabin" ? (
            <form onSubmit={onAddCabin} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>ফ্লোর (তলা)</span>
                <input className={inputCls} value={cabFloor} onChange={(e) => setCabFloor(e.target.value)} placeholder="যেমন: ৩য় তলা" required />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>কেবিন / রুম নম্বর</span>
                <input className={inputCls} value={cabNumber} onChange={(e) => setCabNumber(e.target.value)} placeholder="যেমন: ৩০১" required />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>কেবিনের ধরন</span>
                <select className={inputCls} value={cabType} onChange={(e) => setCabType(e.target.value)}>
                  <option value="cabin">নন-এসি কেবিন</option>
                  <option value="ac_cabin">এসি কেবিন (AC)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>দৈনিক ভাড়া (টাকা)</span>
                <input className={inputCls} type="number" min="0" value={cabRent} onChange={(e) => setCabRent(e.target.value)} placeholder="যেমন: 2000" required />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={cabBusy}
                  className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
                >
                  {cabBusy ? "যোগ হচ্ছে..." : "+ কেবিন যোগ করুন"}
                </button>
              </div>
              {cabErr ? <p className="text-xs font-semibold text-rose-600 sm:col-span-2 lg:col-span-5">{cabErr}</p> : null}
              {cabMsg ? <p className="text-xs font-semibold text-emerald-700 sm:col-span-2 lg:col-span-5">{cabMsg}</p> : null}
            </form>
          ) : (
            <div className="flex flex-col gap-6">
              <form onSubmit={onAddWardWithBeds} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                  <span>ফ্লোর (তলা)</span>
                  <input className={inputCls} value={wFloor} onChange={(e) => setWFloor(e.target.value)} placeholder="যেমন: ২য় তলা" required />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 lg:col-span-2">
                  <span>রুম / ওয়ার্ডের নাম</span>
                  <input className={inputCls} value={wName} onChange={(e) => setWName(e.target.value)} placeholder="যেমন: রুম ২০১ (পুরুষ ওয়ার্ড)" required />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                  <span>ওয়ার্ডের ধরন</span>
                  <select className={inputCls} value={wType} onChange={(e) => setWType(e.target.value)}>
                    <option value="general">জেনারেল ওয়ার্ড</option>
                    <option value="maternity">মাতৃসদন (Maternity)</option>
                    <option value="post_op">পোস্ট-অপ</option>
                    <option value="icu">ICU</option>
                    <option value="nicu">NICU</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                  <span>মোট বেড সংখ্যা</span>
                  <input className={inputCls} type="number" min="1" max="30" value={wBedCount} onChange={(e) => setWBedCount(e.target.value)} required />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                  <span>প্রতি বেড ভাড়া (৳/দিন)</span>
                  <input className={inputCls} type="number" min="0" value={wRent} onChange={(e) => setWRent(e.target.value)} placeholder="যেমন: 600" required />
                </label>
                <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-6">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <span>বেড প্রিফিক্স:</span>
                    <input className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" value={wBedPrefix} onChange={(e) => setWBedPrefix(e.target.value)} />
                  </label>
                  <button
                    type="submit"
                    disabled={wBusy}
                    className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    {wBusy ? "তৈরি হচ্ছে..." : "+ রুম ও সব বেড একসাথে তৈরি করুন"}
                  </button>
                </div>
                {wErr ? <p className="text-xs font-semibold text-rose-600 sm:col-span-2 lg:col-span-6">{wErr}</p> : null}
                {wMsg ? <p className="text-xs font-semibold text-emerald-700 sm:col-span-2 lg:col-span-6">{wMsg}</p> : null}
              </form>

              {wards.filter((w) => w.type !== "cabin").length > 0 ? (
                <form onSubmit={onAddSingleBed} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
                  <div className="text-xs font-bold text-slate-700 sm:col-span-4">আগের কোনো রুমে আলাদা বেড যোগ করুন:</div>
                  <select className={inputCls} value={addWardId} onChange={(e) => setAddWardId(e.target.value)}>
                    <option value="">রুম / ওয়ার্ড বাছাই করুন</option>
                    {wards.filter((w) => w.type !== "cabin").map((w) => (
                      <option key={w.id} value={w.id}>{w.name}{w.floor ? ` (${w.floor})` : ""}</option>
                    ))}
                  </select>
                  <input className={inputCls} value={addBedNo} onChange={(e) => setAddBedNo(e.target.value)} placeholder="বেড নম্বর (যেমন: বেড-৫)" />
                  <input className={inputCls} type="number" min="0" value={addBedRent} onChange={(e) => setAddBedRent(e.target.value)} placeholder="ভাড়া (৳/দিন)" />
                  <button type="submit" disabled={addBusy} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700">
                    {addBusy ? "..." : "+ বেড যোগ"}
                  </button>
                </form>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {/* কেবিন তালিকা */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">কেবিন তালিকা ({toBnDigits(cabinBeds.length)}টি)</h2>
            <p className="text-xs text-slate-500">ফ্লোর, কেবিন নম্বর, ধরন ও দৈনিক ভাড়া</p>
          </div>
        </div>
        {cabinBeds.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            এখনো কোনো কেবিন সেট করা হয়নি। উপরের “কেবিন সেটআপ” থেকে যোগ করুন।
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cabinBeds.map((b) => {
              const w = wardById[b.wardId];
              return (
                <div
                  key={b.id}
                  className={`rounded-2xl border p-4 ${
                    b.status === "occupied"
                      ? "border-rose-200 bg-rose-50/60"
                      : b.status === "cleaning"
                      ? "border-amber-200 bg-amber-50/60"
                      : "border-emerald-200 bg-emerald-50/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">কেবিন {b.number}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm">
                      {BED_STATUS_LABELS[b.status]}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    {w?.floor || b.wardName} · {BED_TYPE_LABELS[b.type] || b.type}
                  </div>
                  <div className="mt-2 text-base font-extrabold text-teal-800">{formatBDT(b.dailyCharge)} / দিন</div>
                  {canManage && b.status !== "occupied" ? (
                    <button
                      type="button"
                      disabled={rowBusy === b.id}
                      onClick={() => setBedStatus(b.id, b.status === "cleaning" ? "available" : "cleaning")}
                      className="mt-2 text-[11px] font-semibold text-slate-600 underline hover:text-teal-700"
                    >
                      {b.status === "cleaning" ? "ফাঁকা হিসেবে মার্ক করুন" : "পরিষ্কারে রাখুন"}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ওয়ার্ড ও রুমের বেড তালিকা */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">ওয়ার্ড ও রুমের বেড তালিকা ({toBnDigits(wardBeds.length)}টি)</h2>
          <p className="text-xs text-slate-500">প্রতিটি ফ্লোর ও রুম অনুযায়ী বেড নম্বর ও ভাড়া</p>
        </div>
        {wardBeds.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            এখনো কোনো ওয়ার্ডের বেড সেট করা হয়নি। উপরের “ওয়ার্ড / রুম ও বেড সেটআপ” থেকে যোগ করুন।
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {wards
              .filter((w) => w.type !== "cabin")
              .map((w) => {
                const list = wardBeds.filter((b) => b.wardId === w.id);
                if (!list.length) return null;
                return (
                  <div key={w.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {w.name} {w.floor ? <span className="text-teal-700">({w.floor})</span> : null}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {WARD_TYPE_LABELS[w.type] || w.type} · মোট {toBnDigits(list.length)}টি বেড
                        </p>
                      </div>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {list.map((b) => (
                        <div
                          key={b.id}
                          className={`rounded-xl border p-3 text-xs ${
                            b.status === "occupied"
                              ? "border-rose-200 bg-rose-50"
                              : b.status === "cleaning"
                              ? "border-amber-200 bg-amber-50"
                              : "border-emerald-200 bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{b.number}</span>
                            <span className="font-semibold text-slate-600">{BED_STATUS_LABELS[b.status]}</span>
                          </div>
                          <div className="mt-1 font-bold text-teal-800">{formatBDT(b.dailyCharge)} / দিন</div>
                          {canManage && b.status !== "occupied" ? (
                            <button
                              type="button"
                              disabled={rowBusy === b.id}
                              onClick={() => setBedStatus(b.id, b.status === "cleaning" ? "available" : "cleaning")}
                              className="mt-1.5 text-[11px] text-slate-500 underline hover:text-teal-700"
                            >
                              {b.status === "cleaning" ? "ফাঁকা করুন" : "পরিষ্কারে রাখুন"}
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}
