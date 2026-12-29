"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { DAY_NAMES_BN } from "@/lib/website/defaults.js";

function cleanWaPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("01") && digits.length === 11) return `88${digits}`;
  return digits;
}

function formatSchedule(schedule = []) {
  if (!Array.isArray(schedule) || schedule.length === 0) return "চেম্বারের সময় জানতে কল করুন";
  const days = schedule
    .map((s) => DAY_NAMES_BN[s.day] ?? "")
    .filter(Boolean)
    .join(", ");
  const first = schedule[0];
  const time = first?.start && first?.end ? `${first.start} – ${first.end}` : "";
  return [days, time].filter(Boolean).join(" · ");
}

export default function PublicClinicSite({
  clinic,
  config,
  doctors = [],
  tests = [],
  packages = [],
  previewMode = false,
}) {
  const [testSearch, setTestSearch] = useState("");
  const [testCategory, setTestCategory] = useState("ALL");
  const [docSpecialty, setDocSpecialty] = useState("ALL");
  const [bookingModal, setBookingModal] = useState(null); // { title, doctorName?, packageName? }
  const [bName, setBName] = useState("");
  const [bPhone, setBPhone] = useState("");
  const [bDate, setBDate] = useState("");
  const [bSent, setBSent] = useState(false);

  const primary = config.primaryColor || "#0f766e";
  const secondary = config.secondaryColor || "#0d9488";
  const accent = config.accentColor || "#f59e0b";
  const heroBg = config.heroBg || "#f0fdfa";
  const waNum = cleanWaPhone(config.whatsapp || config.hotline);
  const initials = (clinic?.name || "CL").trim().slice(0, 2).toUpperCase();

  const specialties = useMemo(() => {
    const s = new Set();
    for (const d of doctors) if (d.specialty) s.add(d.specialty);
    return ["ALL", ...Array.from(s)];
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    if (docSpecialty === "ALL") return doctors;
    return doctors.filter((d) => d.specialty === docSpecialty);
  }, [doctors, docSpecialty]);

  const testCategories = useMemo(() => {
    const s = new Set();
    for (const t of tests) s.add(t.category || "অন্যান্য");
    return ["ALL", ...Array.from(s)];
  }, [tests]);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    return tests.filter((t) => {
      if (testCategory !== "ALL" && (t.category || "অন্যান্য") !== testCategory) return false;
      if (!q) return true;
      return (
        (t.name || "").toLowerCase().includes(q) ||
        (t.code || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q)
      );
    });
  }, [tests, testSearch, testCategory]);

  const enabledMap = useMemo(() => {
    const map = {};
    for (const s of config.sections || []) map[s.id] = s.enabled;
    return map;
  }, [config.sections]);

  function openBooking(payload) {
    setBSent(false);
    setBookingModal(payload);
  }

  function submitBooking(e) {
    e.preventDefault();
    const lines = [
      `🏥 *${clinic?.name}* — অনলাইন সিরিয়াল / বুকিং অনুরোধ`,
      `📌 বিষয়: ${bookingModal?.title || "ডাক্তার সিরিয়াল"}`,
      `👤 রোগীর নাম: ${bName}`,
      `📞 মোবাইল: ${bPhone}`,
    ];
    if (bDate) lines.push(`📅 পছন্দের তারিখ: ${bDate}`);
    const text = encodeURIComponent(lines.join("\n"));
    if (waNum) {
      window.open(`https://wa.me/${waNum}?text=${text}`, "_blank", "noopener,noreferrer");
    }
    setBSent(true);
  }

  const renderSection = (secId) => {
    switch (secId) {
      case "hero":
        return (
          <section key="hero" style={{ backgroundColor: heroBg }} className="border-b border-slate-200/70">
            <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
              <div className="lg:col-span-7">
                {config.heroBadge ? (
                  <span
                    style={{ color: primary, borderColor: `${primary}33`, backgroundColor: "#ffffff" }}
                    className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-extrabold shadow-xs"
                  >
                    <span style={{ backgroundColor: accent }} className="h-2 w-2 rounded-full" />
                    {config.heroBadge}
                  </span>
                ) : null}
                <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
                  {config.heroTitle}
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                  {config.heroSubtitle}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {config.showOnlineBooking ? (
                    <button
                      type="button"
                      onClick={() => openBooking({ title: "ডাক্তার সিরিয়াল / টেস্ট বুকিং" })}
                      style={{ backgroundColor: primary }}
                      className="rounded-xl px-6 py-3 text-sm font-extrabold text-white shadow-md transition hover:opacity-95"
                    >
                      📅 অনলাইন সিরিয়াল নিন
                    </button>
                  ) : null}
                  {enabledMap.tests ? (
                    <a
                      href="#tests"
                      className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 shadow-xs hover:bg-slate-50"
                    >
                      🧪 টেস্ট তালিকা দেখুন
                    </a>
                  ) : null}
                  {config.hotline ? (
                    <a
                      href={`tel:${config.hotline}`}
                      className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-white"
                    >
                      📞 {config.hotline}
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="lg:col-span-5">
                {config.heroImageUrl ? (
                  <div className="overflow-hidden rounded-3xl border-4 border-white shadow-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={config.heroImageUrl}
                      alt={clinic?.name}
                      className="h-72 w-full object-cover sm:h-80"
                    />
                  </div>
                ) : (
                  <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                      <div
                        style={{ backgroundColor: primary }}
                        className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow"
                      >
                        {initials}
                      </div>
                      <div>
                        <p className="text-base font-extrabold text-slate-900">{clinic?.name}</p>
                        <p className="text-xs font-semibold text-slate-500">{config.openingHours}</p>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-slate-50 p-3.5">
                        <p className="text-2xl font-extrabold" style={{ color: primary }}>
                          {toBnDigits(doctors.length)}+
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-slate-600">বিশেষজ্ঞ ডাক্তার</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-3.5">
                        <p className="text-2xl font-extrabold" style={{ color: secondary }}>
                          {toBnDigits(tests.length)}+
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-slate-600">ডায়াগনস্টিক টেস্ট</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-3.5">
                        <p className="text-2xl font-extrabold text-slate-900">১০০%</p>
                        <p className="mt-0.5 text-xs font-bold text-slate-600">ডিজিটাল ল্যাব রিপোর্ট</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-3.5">
                        <p className="text-2xl font-extrabold" style={{ color: accent }}>২৪/৭</p>
                        <p className="mt-0.5 text-xs font-bold text-slate-600">রোগী সহায়তা</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case "highlights":
        return (
          <section key="highlights" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(config.highlights || []).map((h, idx) => (
                <div key={idx} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl">
                    {h.icon || "✓"}
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{h.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{h.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );

      case "doctors":
        return (
          <section id="doctors" key="doctors" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: primary }}>
                  বিশেষজ্ঞ কনসালটেন্ট
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-slate-900">আমাদের ডাক্তার ও চেম্বার সময়সূচি</h2>
              </div>
              {specialties.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                  {specialties.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setDocSpecialty(sp)}
                      style={docSpecialty === sp ? { backgroundColor: primary, color: "#fff" } : undefined}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        docSpecialty === sp ? "shadow-sm" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {sp === "ALL" ? "সব বিভাগ" : sp}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {filteredDoctors.length === 0 ? (
              <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                ডাক্তারদের তালিকা শীঘ্রই যুক্ত হবে।
              </p>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredDoctors.map((doc) => (
                  <div key={doc.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
                    <div>
                      <div className="flex items-start gap-3.5">
                        {doc.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={doc.photo} alt={doc.name} className="h-14 w-14 rounded-2xl object-cover border border-slate-200" />
                        ) : (
                          <div
                            style={{ backgroundColor: `${primary}18`, color: primary }}
                            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold"
                          >
                            🩺
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-slate-900">{doc.name}</h3>
                          {doc.degrees ? <p className="text-xs font-semibold text-slate-600">{doc.degrees}</p> : null}
                          {doc.specialty ? (
                            <span
                              style={{ color: primary, backgroundColor: `${primary}12` }}
                              className="mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                            >
                              {doc.specialty}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                        <p className="font-bold text-slate-800">🕒 চেম্বার সময়:</p>
                        <p className="mt-0.5">{formatSchedule(doc.schedule)}</p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      {config.showDoctorFees && doc.visitFee > 0 ? (
                        <span className="font-mono text-sm font-extrabold text-slate-900">
                          ভিজিট: {formatBDT(doc.visitFee)}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-500">সিরিয়ালের জন্য বুক করুন</span>
                      )}
                      {config.showOnlineBooking ? (
                        <button
                          type="button"
                          onClick={() => openBooking({ title: `ডাক্তার সিরিয়াল — ${doc.name}` })}
                          style={{ backgroundColor: primary }}
                          className="rounded-xl px-3.5 py-2 text-xs font-extrabold text-white transition hover:opacity-90"
                        >
                          সিরিয়াল নিন
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case "tests":
        return (
          <section id="tests" key="tests" className="border-y border-slate-200/70 bg-slate-50/70 py-12">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: primary }}>
                    ডায়াগনস্টিক ল্যাব
                  </p>
                  <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                    টেস্ট ও মূল্য তালিকা ({toBnDigits(filteredTests.length)}টি)
                  </h2>
                </div>
                <input
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                  placeholder="🔍 টেস্টের নাম খুঁজুন... (যেমন: CBC, USG, X-Ray)"
                  className="w-full max-w-xs rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-slate-500"
                />
              </div>

              {testCategories.length > 1 ? (
                <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
                  {testCategories.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTestCategory(c)}
                      style={testCategory === c ? { backgroundColor: primary, color: "#fff" } : undefined}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        testCategory === c ? "shadow-xs" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {c === "ALL" ? "সব টেস্ট" : c}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="mt-5 grid max-h-[440px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTests.length === 0 ? (
                  <p className="col-span-full py-8 text-center text-sm text-slate-500">কোনো টেস্ট পাওয়া যায়নি।</p>
                ) : (
                  filteredTests.slice(0, 60).map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{t.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {t.category} {t.reportTime ? `· রিপোর্ট: ${t.reportTime}` : ""}
                        </p>
                      </div>
                      {config.showTestPrices ? (
                        <span className="shrink-0 font-mono text-sm font-extrabold" style={{ color: primary }}>
                          {formatBDT(t.price)}
                        </span>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        );

      case "packages":
        if (packages.length === 0 && !previewMode) return null;
        return (
          <section id="packages" key="packages" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: primary }}>
              সাশ্রয়ী প্যাকেজ
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900">হেলথ চেকআপ প্যাকেজসমূহ</h2>

            {packages.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                ম্যানেজার প্যানেলের "হেলথ প্যাকেজ" মেনু থেকে প্যাকেজ যোগ করলে এখানে অটো দেখাবে।
              </p>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {packages.map((pkg) => (
                  <div key={pkg.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div>
                      <span
                        style={{ backgroundColor: `${accent}22`, color: "#92400e" }}
                        className="inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold"
                      >
                        🎁 {toBnDigits(pkg.testCount)}টি টেস্ট একসাথে
                      </span>
                      <h3 className="mt-2.5 text-lg font-extrabold text-slate-900">{pkg.name}</h3>
                      {pkg.description ? <p className="mt-1 text-xs text-slate-600">{pkg.description}</p> : null}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="font-mono text-lg font-extrabold" style={{ color: primary }}>
                        {formatBDT(pkg.price)}
                      </span>
                      {config.showOnlineBooking ? (
                        <button
                          type="button"
                          onClick={() => openBooking({ title: `হেলথ প্যাকেজ বুকিং — ${pkg.name}` })}
                          style={{ backgroundColor: primary }}
                          className="rounded-xl px-4 py-2 text-xs font-extrabold text-white hover:opacity-90"
                        >
                          বুক করুন
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case "customBlocks":
        if (!config.customBlocks || config.customBlocks.length === 0) return null;
        return (
          <section key="customBlocks" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            <div className="grid gap-4 md:grid-cols-2">
              {config.customBlocks.map((b) => (
                <div
                  key={b.id}
                  style={{ borderColor: `${primary}33`, background: `linear-gradient(135deg, ${heroBg}, #ffffff)` }}
                  className="flex flex-col justify-between rounded-2xl border p-6 shadow-sm"
                >
                  <div>
                    {b.badge ? (
                      <span style={{ backgroundColor: accent }} className="inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold text-white">
                        {b.badge}
                      </span>
                    ) : null}
                    <h3 className="mt-2 text-xl font-extrabold text-slate-900">{b.title}</h3>
                    {b.subtitle ? <p className="mt-1.5 text-sm text-slate-600">{b.subtitle}</p> : null}
                  </div>
                  {b.ctaText ? (
                    <div className="mt-4">
                      {b.ctaLink ? (
                        <a
                          href={b.ctaLink}
                          target="_blank"
                          rel="noreferrer"
                          style={{ backgroundColor: primary }}
                          className="inline-block rounded-xl px-4 py-2 text-xs font-extrabold text-white"
                        >
                          {b.ctaText}
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openBooking({ title: b.title })}
                          style={{ backgroundColor: primary }}
                          className="rounded-xl px-4 py-2 text-xs font-extrabold text-white"
                        >
                          {b.ctaText}
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        );

      case "about":
        return (
          <section id="about" key="about" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xs sm:p-10">
              <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: primary }}>
                আমাদের সম্পর্কে
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900">{clinic?.name}</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {config.aboutText}
              </p>
            </div>
          </section>
        );

      case "contact":
        return (
          <section id="contact" key="contact" className="border-t border-slate-200 bg-slate-900 py-12 text-slate-100">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <h2 className="text-2xl font-extrabold text-white">যোগাযোগ ও ঠিকানা</h2>
                <div className="mt-4 space-y-2.5 text-sm text-slate-300">
                  {config.address ? <p>📍 <b className="text-white">ঠিকানা:</b> {config.address}</p> : null}
                  {config.hotline ? <p>📞 <b className="text-white">হটলাইন:</b> {config.hotline}</p> : null}
                  {config.email ? <p>✉️ <b className="text-white">ইমেইল:</b> {config.email}</p> : null}
                  {config.openingHours ? <p>🕒 <b className="text-white">খোলা থাকে:</b> {config.openingHours}</p> : null}
                </div>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  {config.hotline ? (
                    <a
                      href={`tel:${config.hotline}`}
                      style={{ backgroundColor: primary }}
                      className="rounded-xl px-4 py-2.5 text-xs font-extrabold text-white"
                    >
                      📞 এখনই কল করুন
                    </a>
                  ) : null}
                  {waNum ? (
                    <a
                      href={`https://wa.me/${waNum}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      💬 হোয়াটসঅ্যাপ
                    </a>
                  ) : null}
                  {config.facebookUrl ? (
                    <a
                      href={config.facebookUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
                    >
                      ফেসবুক পেজ
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="lg:col-span-6">
                {config.googleMapEmbedUrl ? (
                  <iframe
                    src={config.googleMapEmbedUrl}
                    title="Clinic Location Map"
                    className="h-60 w-full rounded-2xl border border-slate-700"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-800/50 p-6 text-center">
                    <p className="text-base font-bold text-white">🏥 {clinic?.name}</p>
                    <p className="mt-1 text-xs text-slate-400">{config.address || "ক্লিনিক লোকেশন"}</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* স্টিকি টপ ন্যাভবার */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            {clinic?.theme?.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={clinic.theme.logo} alt={clinic.name} className="h-9 w-9 rounded-xl object-cover" />
            ) : (
              <div
                style={{ backgroundColor: primary }}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold text-white"
              >
                {initials}
              </div>
            )}
            <span className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
              {clinic?.name}
            </span>
          </div>

          <nav className="hidden items-center gap-5 text-xs font-bold text-slate-600 md:flex">
            {enabledMap.doctors ? <a href="#doctors" className="hover:text-slate-950">ডাক্তার</a> : null}
            {enabledMap.tests ? <a href="#tests" className="hover:text-slate-950">টেস্ট ও মূল্য</a> : null}
            {enabledMap.packages ? <a href="#packages" className="hover:text-slate-950">প্যাকেজ</a> : null}
            {enabledMap.about ? <a href="#about" className="hover:text-slate-950">আমাদের সম্পর্কে</a> : null}
            {enabledMap.contact ? <a href="#contact" className="hover:text-slate-950">যোগাযোগ</a> : null}
          </nav>

          <div className="flex items-center gap-2">
            {config.hotline ? (
              <a
                href={`tel:${config.hotline}`}
                className="hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 sm:inline-block"
              >
                📞 {config.hotline}
              </a>
            ) : null}
            {config.showOnlineBooking ? (
              <button
                type="button"
                onClick={() => openBooking({ title: "অনলাইন সিরিয়াল" })}
                style={{ backgroundColor: primary }}
                className="rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-90"
              >
                সিরিয়াল নিন
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* ডায়নামিক অর্ডার অনুযায়ী সব সক্রিয় সেকশন */}
      <main>
        {(config.sections || []).filter((s) => s.enabled).map((s) => renderSection(s.id))}
      </main>

      {/* ফুটার */}
      <footer className="border-t border-slate-800 bg-slate-950 px-4 py-6 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} {clinic?.name} — সর্বস্বত্ব সংরক্ষিত।</p>
          <div className="flex items-center gap-4">
            <Link href="/login/frontdesk" className="hover:text-white">ফ্রন্টডেস্ক লগইন</Link>
            <Link href="/login/manager" className="hover:text-white">ম্যানেজার লগইন</Link>
          </div>
        </div>
      </footer>

      {/* অনলাইন সিরিয়াল / বুকিং মডাল */}
      {bookingModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-bold" style={{ color: primary }}>অনলাইন সিরিয়াল অনুরোধ</p>
                <h3 className="text-base font-extrabold text-slate-900">{bookingModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setBookingModal(null)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600"
              >
                ✕
              </button>
            </div>

            {bSent ? (
              <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-center">
                <p className="text-sm font-extrabold text-emerald-900">✓ আপনার অনুরোধ প্রস্তুত হয়েছে!</p>
                <p className="mt-1 text-xs text-emerald-800">
                  {waNum
                    ? "হোয়াটসঅ্যাপে মেসেজ পাঠিয়ে দিন—আমাদের ফ্রন্টডেস্ক থেকে দ্রুত কনফার্ম করা হবে।"
                    : `সিরিয়াল কনফার্ম করতে কল করুন: ${config.hotline}`}
                </p>
                <button
                  type="button"
                  onClick={() => setBookingModal(null)}
                  className="mt-3 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white"
                >
                  ঠিক আছে
                </button>
              </div>
            ) : (
              <form onSubmit={submitBooking} className="mt-4 flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-bold text-slate-700">রোগীর নাম *</span>
                  <input
                    required
                    value={bName}
                    onChange={(e) => setBName(e.target.value)}
                    placeholder="আপনার পূর্ণ নাম লিখুন"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-bold text-slate-700">মোবাইল নম্বর *</span>
                  <input
                    required
                    value={bPhone}
                    onChange={(e) => setBPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-bold text-slate-700">পছন্দের তারিখ</span>
                  <input
                    type="date"
                    value={bDate}
                    onChange={(e) => setBDate(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
                  />
                </label>
                <button
                  type="submit"
                  style={{ backgroundColor: primary }}
                  className="mt-1 rounded-xl px-4 py-2.5 text-sm font-extrabold text-white shadow hover:opacity-95"
                >
                  {waNum ? "💬 হোয়াটসঅ্যাপে সিরিয়াল পাঠান" : "✓ সিরিয়াল নিশ্চিত করুন"}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
