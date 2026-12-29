"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";
import { formatBDT, takaToPaisa, toBnDigits } from "@/lib/money.js";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";

const CODE_BADGE_COLORS = [
  "bg-violet-50 text-violet-700 border-violet-100",
  "bg-emerald-50 text-emerald-700 border-emerald-100",
  "bg-sky-50 text-sky-700 border-sky-100",
  "bg-amber-50 text-amber-700 border-amber-100",
  "bg-rose-50 text-rose-700 border-rose-100",
];

const PAY_OPTIONS = [
  { id: "cash", label: "নগদ (Cash)", icon: "💵" },
  { id: "bkash", label: "বিকাশ", icon: "📱" },
  { id: "nagad", label: "নগদ অ্যাপ", icon: "🟠" },
  { id: "card", label: "কার্ড / POS", icon: "💳" },
];

export default function POSBillingCounter({
  tests = [],
  packages = [],
  doctors = [],
  referrers = [],
  taxPercent = 0,
  canDiscount = true,
  canPay = true,
  canPrint = true,
  settings = {},
  prefill = null,
}) {
  const router = useRouter();

  const [linkedPatient, setLinkedPatient] = useState(prefill?.patient || null);
  const [appointmentId, setAppointmentId] = useState(prefill?.appointmentId || "");
  const [pName, setPName] = useState(prefill?.patient?.name || "");
  const [pPhone, setPPhone] = useState(prefill?.patient?.phone || "");
  const [pAge, setPAge] = useState(prefill?.patient?.age != null ? String(prefill.patient.age) : "25");
  const [pAgeUnit, setPAgeUnit] = useState(prefill?.patient?.ageUnit || "year");
  const [pGender, setPGender] = useState(prefill?.patient?.gender || "male");
  const [pAddress, setPAddress] = useState(prefill?.patient?.address || "");
  const [referrerId, setReferrerId] = useState("");
  const [doctorNote, setDoctorNote] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");

  const [cart, setCart] = useState(() => {
    if (prefill?.visit?.doctorId) {
      return [
        {
          key: `visit:${prefill.visit.doctorId}`,
          type: "visit",
          refId: prefill.visit.doctorId,
          name: `ডাক্তার ভিজিট — ${prefill.visit.doctorName}`,
          code: "VISIT",
          unitPrice: Number(prefill.visit.fee) || 0,
          qty: 1,
        },
      ];
    }
    return [];
  });

  const [showExtra, setShowExtra] = useState(false);
  const [extraName, setExtraName] = useState("");
  const [extraPrice, setExtraPrice] = useState("");

  const [discountPercent, setDiscountPercent] = useState("0");
  const [customDiscMode, setCustomDiscMode] = useState(false);
  const [discountDoctorId, setDiscountDoctorId] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [paidTaka, setPaidTaka] = useState("");
  const [autoFullPaid, setAutoFullPaid] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastInvoice, setLastInvoice] = useState(null);

  const categoryCounts = useMemo(() => {
    const map = new Map();
    for (const t of tests) {
      const c = t.category || "অন্যান্য";
      map.set(c, (map.get(c) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [tests]);

  const filteredTests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter((t) => {
      if (category !== "ALL" && category !== "PACKAGES" && (t.category || "অন্যান্য") !== category) return false;
      if (!q) return true;
      return (
        (t.name || "").toLowerCase().includes(q) ||
        (t.code || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q)
      );
    });
  }, [tests, search, category]);

  const selectedTestIds = useMemo(
    () => new Set(cart.filter((c) => c.type === "test").map((c) => c.refId)),
    [cart]
  );

  const selectedPackageIds = useMemo(
    () => new Set(cart.filter((c) => c.type === "package").map((c) => c.refId)),
    [cart]
  );

  function togglePackage(pkg) {
    setError("");
    const key = `package:${pkg.id}`;
    setCart((prev) => {
      if (prev.some((c) => c.key === key)) return prev.filter((c) => c.key !== key);
      return [
        ...prev,
        {
          key,
          type: "package",
          refId: pkg.id,
          name: `প্যাকেজ: ${pkg.name}`,
          code: `${toBnDigits(pkg.testCount)}টি টেস্ট`,
          unitPrice: Number(pkg.price) || 0,
          qty: 1,
        },
      ];
    });
  }

  function toggleTest(t) {
    setError("");
    const key = `test:${t.id}`;
    setCart((prev) => {
      const exists = prev.some((c) => c.key === key);
      if (exists) return prev.filter((c) => c.key !== key);
      return [
        ...prev,
        {
          key,
          type: "test",
          refId: t.id,
          name: t.name,
          code: t.code,
          unitPrice: Number(t.price) || 0,
          qty: 1,
        },
      ];
    });
  }

  function addDoctorVisit(docId) {
    const d = doctors.find((x) => x.id === docId);
    if (!d) return;
    const key = `visit:${d.id}`;
    setCart((prev) => {
      if (prev.some((c) => c.key === key)) return prev;
      return [
        ...prev,
        {
          key,
          type: "visit",
          refId: d.id,
          name: `ডাক্তার ভিজিট — ${d.name}`,
          code: "VISIT",
          unitPrice: Number(d.visitFee) || 0,
          qty: 1,
        },
      ];
    });
  }

  function addCustomService() {
    const nm = extraName.trim();
    const pr = takaToPaisa(extraPrice);
    if (!nm || pr == null || pr < 0) {
      setError("সেবার নাম ও সঠিক টাকা দিন");
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        key: `service:${Date.now()}`,
        type: "service",
        name: nm,
        code: "SRV",
        unitPrice: pr,
        qty: 1,
      },
    ]);
    setExtraName("");
    setExtraPrice("");
    setShowExtra(false);
  }

  function removeItem(key) {
    setCart((prev) => prev.filter((c) => c.key !== key));
  }

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.qty) || 1), 0),
    [cart]
  );
  const discPct = Math.max(0, Math.min(100, Number(discountPercent) || 0));
  const discountPaisa = Math.round((subtotal * discPct) / 100);
  const afterDiscount = Math.max(0, subtotal - discountPaisa);
  const taxPaisa = taxPercent > 0 ? Math.round((afterDiscount * taxPercent) / 100) : 0;
  const netPayable = afterDiscount + taxPaisa;

  const effectivePaidPaisa = useMemo(() => {
    if (!canPay) return 0;
    if (autoFullPaid) return netPayable;
    const parsed = takaToPaisa(paidTaka);
    return parsed != null && parsed > 0 ? Math.min(parsed, netPayable) : 0;
  }, [canPay, autoFullPaid, paidTaka, netPayable]);

  const rawEnteredPaisa = useMemo(() => {
    if (autoFullPaid) return netPayable;
    const parsed = takaToPaisa(paidTaka);
    return parsed != null && parsed > 0 ? parsed : 0;
  }, [autoFullPaid, paidTaka, netPayable]);

  const duePaisa = Math.max(0, netPayable - effectivePaidPaisa);
  const changePaisa = Math.max(0, rawEnteredPaisa - netPayable);

  function resetCounter() {
    setLinkedPatient(null);
    setAppointmentId("");
    setPName("");
    setPPhone("");
    setPAge("25");
    setPAgeUnit("year");
    setPGender("male");
    setPAddress("");
    setReferrerId("");
    setDoctorNote("");
    setCart([]);
    setDiscountPercent("0");
    setCustomDiscMode(false);
    setDiscountDoctorId("");
    setDiscountReason("");
    setPayMethod("cash");
    setPaidTaka("");
    setAutoFullPaid(true);
    setSearch("");
    setError("");
  }

  async function submitBill(openPrintAfter) {
    setError("");
    if (!linkedPatient && pName.trim().length < 2) {
      setError("রোগীর নাম লিখুন (কমপক্ষে ২ অক্ষর)");
      return;
    }
    if (cart.length === 0) {
      setError("বাম পাশ থেকে কমপক্ষে একটি টেস্টে ক্লিক করে কার্টে যোগ করুন");
      return;
    }
    if (discPct > 0 && settings?.requireDiscountDoctor && !discountDoctorId) {
      setError("ডিসকাউন্ট দিতে অনুমোদনকারী ডাক্তার বাছুন");
      return;
    }

    const payload = {
      items: cart.map((c) => ({
        type: c.type,
        refId: c.refId || undefined,
        name: c.type === "service" ? c.name : undefined,
        unitPrice: c.type === "service" ? c.unitPrice : undefined,
        qty: c.qty || 1,
      })),
      discountPercent: discPct > 0 ? discPct : undefined,
      discountDoctorId: discPct > 0 && discountDoctorId ? discountDoctorId : undefined,
      discountReason: discPct > 0 && discountReason.trim() ? discountReason.trim() : undefined,
      referrerId: referrerId || undefined,
      note: doctorNote.trim() || undefined,
      payments:
        canPay && effectivePaidPaisa > 0
          ? [{ amount: effectivePaidPaisa, method: payMethod }]
          : [],
    };

    if (linkedPatient?.id) {
      payload.patientId = linkedPatient.id;
      if (appointmentId) payload.appointmentId = appointmentId;
    } else {
      payload.walkInPatient = {
        name: pName.trim(),
        age: Math.max(0, Math.min(130, parseInt(pAge, 10) || 25)),
        ageUnit: pAgeUnit,
        gender: pGender,
        phone: pPhone.trim(),
        address: pAddress.trim(),
      };
    }

    setBusy(true);
    const res = await apiFetch("/api/v1/invoices", { method: "POST", body: payload });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "বিল সেভ করা যায়নি");
      return;
    }

    const inv = res.data.invoice;
    setLastInvoice(inv);
    if (openPrintAfter && canPrint) {
      router.push(`/dashboard/billing/${inv.id}/print`);
    } else {
      resetCounter();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {lastInvoice ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
          <div>
            <span className="font-extrabold text-emerald-900">
              ✓ বিল {lastInvoice.invoiceNo} সফলভাবে সেভ হয়েছে!
            </span>{" "}
            <span className="text-xs text-emerald-700">(ল্যাব ওয়ার্কলিস্টে স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে)</span>
          </div>
          <div className="flex items-center gap-2">
            {canPrint ? (
              <Link
                href={`/dashboard/billing/${lastInvoice.id}/print`}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                🖨️ রিসিট প্রিন্ট করুন
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => setLastInvoice(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          ⚠️ {error}
        </div>
      ) : null}

      {/* ২-কলাম প্রো POS লেআউট (ইমেজ ৩-এর মতো: বামে ৮ কল, ডানে স্টিকি ৪ কল কার্ট) */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* বাম পাশ: রোগীর তথ্য + ক্লিকেবল টেস্ট গ্রিড */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* ১. ওয়াক-ইন রোগীর তথ্য কার্ড */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-extrabold text-slate-900">ওয়াক-ইন রোগীর তথ্য</h2>
              <button
                type="button"
                onClick={resetCounter}
                className="text-xs font-bold text-cyan-600 hover:text-cyan-800"
              >
                + নতুন রোগী
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-semibold text-slate-500">রোগীর নাম *</label>
                <input
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  disabled={!!linkedPatient}
                  placeholder="যেমন: কামাল উদ্দিন আহমেদ"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-500">মোবাইল নম্বর</label>
                <input
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  disabled={!!linkedPatient}
                  placeholder="017XX-XXXXXX"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-500">বয়স</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="0"
                    max="130"
                    value={pAge}
                    onChange={(e) => setPAge(e.target.value)}
                    disabled={!!linkedPatient}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-500">লিঙ্গ</label>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                  {[
                    { id: "male", label: "পুরুষ" },
                    { id: "female", label: "মহিলা" },
                    { id: "other", label: "অন্যান্য" },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      disabled={!!linkedPatient}
                      onClick={() => setPGender(g.id)}
                      className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                        pGender === g.id
                          ? "bg-cyan-500 text-white shadow-xs"
                          : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-semibold text-slate-500">ঠিকানা</label>
                <input
                  value={pAddress}
                  onChange={(e) => setPAddress(e.target.value)}
                  disabled={!!linkedPatient}
                  placeholder="মিরপুর ১০, ঢাকা"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-semibold text-slate-500">রেফারেল ডাক্তার</label>
                <select
                  value={referrerId}
                  onChange={(e) => setReferrerId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">সরাসরি / রেফারেল নেই</option>
                  {referrers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.type})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* ২. ডায়াগনস্টিক টেস্ট ও প্যাকেজ গ্রিড */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-extrabold text-slate-900">ডায়াগনস্টিক টেস্ট ও ইনভেস্টিগেশন</h2>
              <button
                type="button"
                onClick={() => setShowExtra((s) => !s)}
                className="text-xs font-bold text-slate-500 hover:text-cyan-700"
              >
                {showExtra ? "− বন্ধ করুন" : "+ ডাক্তার ভিজিট / কাস্টম সেবা"}
              </button>
            </div>

            {showExtra ? (
              <div className="mt-3 grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12">
                <select
                  onChange={(e) => {
                    if (e.target.value) addDoctorVisit(e.target.value);
                    e.target.value = "";
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
                >
                  <option value="">+ ডাক্তার ভিজিট যোগ করুন</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({formatBDT(d.visitFee)})
                    </option>
                  ))}
                </select>
                <input
                  value={extraName}
                  onChange={(e) => setExtraName(e.target.value)}
                  placeholder="অন্যান্য সেবার নাম"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
                />
                <input
                  type="number"
                  value={extraPrice}
                  onChange={(e) => setExtraPrice(e.target.value)}
                  placeholder="টাকা"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={addCustomService}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-2"
                >
                  যোগ
                </button>
              </div>
            ) : null}

            {/* সার্চ বক্স */}
            <div className="relative mt-3.5">
              <span className="pointer-events-none absolute left-3.5 top-2.5 text-slate-400">🔍</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="টেস্ট খুঁজুন... যেমন: CBC, USG, X-Ray, Lipid..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
              />
            </div>

            {/* ক্যাটাগরি ফিল্টার পিলস */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategory("ALL")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  category === "ALL"
                    ? "bg-[#0B2545] text-white shadow-xs"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                সব ({toBnDigits(tests.length)})
              </button>
              {packages.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setCategory("PACKAGES")}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    category === "PACKAGES"
                      ? "bg-teal-700 text-white shadow-xs"
                      : "border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                  }`}
                >
                  🎁 হেলথ প্যাকেজ ({toBnDigits(packages.length)})
                </button>
              ) : null}
              {categoryCounts.map(([cat, cnt]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    category === cat
                      ? "bg-[#0B2545] text-white shadow-xs"
                      : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {cat} ({toBnDigits(cnt)})
                </button>
              ))}
            </div>

            {/* ৪-কলাম ক্লিকেবল টেস্ট/প্যাকেজ কার্ড গ্রিড (ইমেজ ৩-এর মতো) */}
            {category === "PACKAGES" ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {packages.map((pkg) => {
                  const active = selectedPackageIds.has(pkg.id);
                  return (
                    <div
                      key={pkg.id}
                      onClick={() => togglePackage(pkg)}
                      className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 transition ${
                        active
                          ? "border-cyan-500 bg-cyan-50/40 ring-2 ring-cyan-500/20"
                          : "border-slate-200/90 bg-white hover:border-cyan-400 hover:shadow-xs"
                      }`}
                    >
                      <div>
                        <span className="inline-block rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-extrabold text-teal-700">
                          {toBnDigits(pkg.testCount)}টি টেস্ট প্যাকেজ
                        </span>
                        <p className="mt-2 text-sm font-bold text-slate-900">{pkg.name}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between pt-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900">
                          {formatBDT(pkg.price)}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                            active
                              ? "bg-cyan-600 text-white"
                              : "border border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {active ? "✓ যুক্ত" : "+ যোগ"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {filteredTests.slice(0, 48).map((t, idx) => {
                  const active = selectedTestIds.has(t.id);
                  const badgeCls = CODE_BADGE_COLORS[idx % CODE_BADGE_COLORS.length];
                  return (
                    <div
                      key={t.id}
                      onClick={() => toggleTest(t)}
                      className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3 transition ${
                        active
                          ? "border-cyan-500 bg-cyan-50/40 ring-2 ring-cyan-500/20"
                          : "border-slate-200/90 bg-white hover:border-cyan-400 hover:shadow-xs"
                      }`}
                    >
                      <div>
                        <span className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${badgeCls}`}>
                          {t.code || "TEST"}
                        </span>
                        <p className="mt-1.5 line-clamp-2 text-xs font-bold leading-snug text-slate-900">
                          {t.name}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-extrabold text-slate-900">
                          {formatBDT(t.price)}
                        </span>
                        <span
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                            active
                              ? "bg-cyan-600 text-white"
                              : "border border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {active ? "✓ যুক্ত" : "+ Add"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ডান পাশ: স্টিকি বিলিং কার্ট (ইমেজ ৩-এর মতো A to Z) */}
        <div className="lg:sticky lg:top-20 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-extrabold text-slate-900">বিলিং কার্ট</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                  {toBnDigits(cart.length)}টি আইটেম
                </span>
              </div>
              {cart.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-bold text-cyan-600 hover:text-rose-600"
                >
                  সব মুছুন
                </button>
              ) : null}
            </div>

            {/* কার্ট আইটেম লিস্ট */}
            <div className="my-3.5 flex max-h-52 flex-col gap-2.5 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-6 text-center text-xs text-slate-400">
                  বাম পাশ থেকে টেস্টে ক্লিক করে কার্টে যোগ করুন
                </p>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-slate-800">{item.name}</span>
                      {item.code ? (
                        <span className="ml-1 font-mono text-[10px] text-slate-400">· {item.code}</span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">
                        {formatBDT(item.unitPrice * item.qty)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        className="text-slate-400 hover:text-rose-600"
                        title="মুছুন"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* সাবটোটাল ও ডিসকাউন্ট পিলস */}
            <div className="border-t border-slate-100 pt-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-slate-600">
                <span>সাবটোটাল</span>
                <span className="font-mono font-bold text-slate-900">{formatBDT(subtotal)}</span>
              </div>

              {canDiscount ? (
                <div className="mt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-500">ডিসকাউন্ট</span>
                    <span className="font-mono font-bold text-emerald-700">
                      {discountPaisa > 0 ? `-${formatBDT(discountPaisa)} (${toBnDigits(discPct)}%)` : "৳০"}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {["0", "5", "10", "15"].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          setCustomDiscMode(false);
                          setDiscountPercent(pct);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          !customDiscMode && discountPercent === pct
                            ? "bg-cyan-500 text-white shadow-xs"
                            : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {toBnDigits(pct)}%
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCustomDiscMode(true)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        customDiscMode
                          ? "bg-cyan-500 text-white shadow-xs"
                          : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      কাস্টম
                    </button>
                  </div>
                  {customDiscMode ? (
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(e.target.value)}
                      placeholder="ডিসকাউন্ট %"
                      className="mt-2 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-cyan-500"
                    />
                  ) : null}
                  {discPct > 0 && settings?.requireDiscountDoctor ? (
                    <select
                      value={discountDoctorId}
                      onChange={(e) => setDiscountDoctorId(e.target.value)}
                      className="mt-2 w-full rounded-lg border border-amber-300 bg-amber-50/50 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">অনুমোদনকারী ডাক্তার বাছুন *</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              ) : null}

              {taxPercent > 0 ? (
                <div className="mt-2 flex items-center justify-between text-slate-500">
                  <span>ভ্যাট ({toBnDigits(taxPercent)}%)</span>
                  <span className="font-mono font-semibold text-slate-800">{formatBDT(taxPaisa)}</span>
                </div>
              ) : null}
            </div>

            {/* ডার্ক নেভি NET PAYABLE হিরো বক্স (ইমেজ ৩-এর মতো) */}
            <div className="mt-4 rounded-2xl bg-[#0B1F3A] px-4 py-3.5 text-white shadow-md shadow-slate-900/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                মোট পরিশোধযোগ্য (NET PAYABLE)
              </p>
              <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight">
                {formatBDT(netPayable)}
              </p>
            </div>

            {/* জমা টাকা ও ফেরত/বকেয়া বক্স */}
            {canPay ? (
              <div className="mt-3.5">
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-7">
                    <input
                      type="number"
                      min="0"
                      value={autoFullPaid ? (netPayable > 0 ? String(Math.round(netPayable / 100)) : "") : paidTaka}
                      onChange={(e) => {
                        setAutoFullPaid(false);
                        setPaidTaka(e.target.value);
                      }}
                      placeholder="জমা টাকা (৳)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-bold text-slate-900 outline-none focus:border-cyan-500 focus:bg-white"
                    />
                  </div>
                  <div className="col-span-5 flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-center font-mono text-[11px] font-bold">
                    {duePaisa > 0 ? (
                      <span className="text-rose-600">বাকি: {formatBDT(duePaisa)}</span>
                    ) : (
                      <span className="text-emerald-700">ফেরত: {formatBDT(changePaisa)}</span>
                    )}
                  </div>
                </div>

                {/* ৪টি পেমেন্ট মেথড বাটন (ইমেজ ৩-এর মতো) */}
                <p className="mt-3 mb-1.5 text-[11px] font-bold text-slate-500">পেমেন্ট মেথড</p>
                <div className="grid grid-cols-2 gap-2">
                  {PAY_OPTIONS.map((m) => {
                    const active = payMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPayMethod(m.id)}
                        className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          active
                            ? "border-emerald-500 bg-emerald-50/70 text-emerald-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span>{m.icon}</span>
                        <span>{m.label}</span>
                        {active ? (
                          <span className="ml-auto flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">
                            ✓
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* ব্রাইট এমারেল্ড সেভ ও রিসিট প্রিন্ট বাটন */}
            <button
              type="button"
              disabled={busy || cart.length === 0}
              onClick={() => submitBill(true)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-500/25 transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>🖨️</span>
              <span>{busy ? "সেভ হচ্ছে..." : `সেভ ও রিসিট প্রিন্ট (${formatBDT(netPayable)})`}</span>
            </button>

            <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] font-bold text-slate-500">
              <button
                type="button"
                disabled={busy || cart.length === 0}
                onClick={() => submitBill(false)}
                className="hover:text-slate-900 disabled:opacity-40"
              >
                ✓ শুধু সেভ করুন
              </button>
              <Link href="/dashboard/billing/due" className="text-rose-600 hover:underline">
                💳 ডিউ কালেকশন →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
