"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/client-api.js";
import { toBnDigits } from "@/lib/money.js";
import { buildPortalUrl, buildStaffPersonalUrl } from "@/lib/portal-links.js";

const fieldClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20";

function genPass() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#";
  let out = "";
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

const ROLE_PORTALS = [
  { slug: "manager", label: "ম্যানেজার পোর্টাল", desc: "ক্লিনিক অ্যাডমিন", tone: "border-teal-200 bg-teal-50/70 text-teal-900" },
  { slug: "frontdesk", label: "ফ্রন্টডেস্ক POS", desc: "রিসেপশন ও বিলিং কাউন্টার", tone: "border-sky-200 bg-sky-50/70 text-sky-900" },
  { slug: "lab", label: "ল্যাব পোর্টাল", desc: "ল্যাব টেকনিশিয়ান", tone: "border-violet-200 bg-violet-50/70 text-violet-900" },
];

export default function StaffManager({
  staff: initial,
  maxStaff,
  currentUserId,
  clinicName = "ক্লিনিক",
  loginUrl: initialLoginUrl = "",
  roles,
}) {
  const [staff, setStaff] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [resetLink, setResetLink] = useState(null);
  const [createdCard, setCreatedCard] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: roles[0]?.value || "receptionist" });

  const baseOrigin =
    initialLoginUrl && initialLoginUrl.startsWith("http")
      ? initialLoginUrl
      : typeof window !== "undefined"
      ? window.location.origin
      : "";

  const activeCount = staff.filter((s) => s.active).length;
  const full = activeCount >= maxStaff;
  const roleLabel = (v) => roles.find((r) => r.value === v)?.label || v;

  async function copyText(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2200);
    } catch {
      setError("কপি করা যায়নি, লিংকটি সিলেক্ট করে কপি করুন");
    }
  }

  function buildStaffMessage({ id, name, email, password, roleText }) {
    const personalLink = buildStaffPersonalUrl(baseOrigin, id);
    const lines = [
      `🏥 *${clinicName}* — ব্যক্তিগত লগইন তথ্য`,
      `👤 নাম: ${name} (${roleText})`,
      `🌐 আপনার লগইন লিংক: ${personalLink}`,
      `📧 ইমেইল: ${email}`,
    ];
    if (password) lines.push(`🔑 পাসওয়ার্ড: ${password}`);
    lines.push("ℹ️ লিংকে ঢুকে নিজের ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।");
    return lines.join("\n");
  }

  async function reload() {
    const res = await apiFetch("/api/v1/staff");
    if (res.ok) setStaff(res.data.staff);
  }

  async function create(e) {
    e.preventDefault();
    setError("");
    setBusy("create");
    const submitted = { ...form };
    const res = await apiFetch("/api/v1/staff", { method: "POST", body: submitted });
    setBusy("");
    if (!res.ok) return setError(res.error);
    const createdId = res.data?.staff?.id || "";
    setCreatedCard({
      id: createdId,
      name: submitted.name,
      email: submitted.email,
      password: submitted.password,
      roleText: roleLabel(submitted.role),
    });
    setForm({ name: "", email: "", password: "", role: form.role });
    await reload();
  }

  async function patch(id, body) {
    setError("");
    setBusy(id);
    const res = await apiFetch(`/api/v1/staff/${id}`, { method: "PATCH", body });
    setBusy("");
    if (!res.ok) return setError(res.error);
    await reload();
  }

  async function makeLink(s) {
    setError("");
    setBusy(`link:${s.id}`);
    const res = await apiFetch(`/api/v1/staff/${s.id}/reset-link`, { method: "POST" });
    setBusy("");
    if (!res.ok) return setError(res.error);
    setResetLink({ name: s.name, url: res.data.link, expiresAt: res.data.expiresAt });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* রোল অনুযায়ী আলাদা পোর্টাল লিংকসমূহ */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold text-slate-900">🔗 আলাদা পোর্টাল লগইন লিংক</p>
            <p className="text-xs text-slate-500">
              ম্যানেজার, ফ্রন্টডেস্ক POS ও ল্যাবের জন্য আলাদা লিংক — আর নিচের তালিকায় প্রতিটি স্টাফের নিজস্ব আলাদা লিংক আছে (ইমেইল-পাসওয়ার্ড দিয়ে লগইন করতে হবে)।
            </p>
          </div>
          <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
            সক্রিয় স্টাফ: {toBnDigits(activeCount)} / {toBnDigits(maxStaff)}
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {ROLE_PORTALS.map((p) => {
            const url = buildPortalUrl(baseOrigin, p.slug);
            return (
              <div key={p.slug} className={`flex flex-col gap-2 rounded-xl border p-3.5 ${p.tone}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">{p.label}</span>
                  <span className="text-[11px] opacity-75">{p.desc}</span>
                </div>
                <input
                  readOnly
                  value={url}
                  onFocus={(e) => e.target.select()}
                  className="w-full rounded-lg border border-white/80 bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-800 outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText(url, `portal:${p.slug}`)}
                    className="flex-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                  >
                    {copiedKey === `portal:${p.slug}` ? "✓ কপি হয়েছে" : "📋 লিংক কপি"}
                  </button>
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    ↗ ওপেন
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {full ? (
          <p className="mt-3 text-xs font-semibold text-amber-800">
            ⚠️ স্টাফ সীমা পূর্ণ। নতুন স্টাফ যোগ করতে কাউকে নিষ্ক্রিয় করুন বা প্যাকেজ আপগ্রেড করুন।
          </p>
        ) : null}
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      {/* নতুন স্টাফ তৈরির পর হ্যান্ডওভার কার্ড */}
      {createdCard ? (
        <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/70 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="rounded-full bg-emerald-200/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                ✓ নতুন স্টাফ ও তার নিজস্ব লগইন লিংক তৈরি হয়েছে!
              </span>
              <h3 className="mt-1.5 text-base font-extrabold text-slate-900">
                {createdCard.name} ({createdCard.roleText})
              </h3>
              <p className="text-xs text-slate-600">এই স্টাফের ব্যক্তিগত লিংক ও পাসওয়ার্ড এখনই পাঠিয়ে দিন।</p>
            </div>
            <button
              type="button"
              onClick={() => setCreatedCard(null)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              বন্ধ করুন
            </button>
          </div>

          <div className="mt-3 grid gap-2 rounded-xl border border-emerald-200 bg-white p-3.5 text-xs md:grid-cols-3">
            <div>
              <span className="text-slate-500">ব্যক্তিগত লগইন লিংক</span>
              <p className="mt-0.5 break-all font-mono font-bold text-teal-800">
                {buildStaffPersonalUrl(baseOrigin, createdCard.id)}
              </p>
            </div>
            <div>
              <span className="text-slate-500">ইমেইল</span>
              <p className="mt-0.5 font-mono font-bold text-slate-900">{createdCard.email}</p>
            </div>
            <div>
              <span className="text-slate-500">পাসওয়ার্ড</span>
              <p className="mt-0.5 font-mono font-bold text-slate-900">{createdCard.password}</p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(buildStaffMessage(createdCard), "created-card")}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              {copiedKey === "created-card" ? "✓ সম্পূর্ণ তথ্য কপি হয়েছে!" : "📋 লিংক ও পাসওয়ার্ড কপি করুন"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(buildStaffMessage(createdCard))}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              💬 হোয়াটসঅ্যাপে পাঠান
            </a>
          </div>
        </div>
      ) : null}

      {/* পাসওয়ার্ড রিসেট লিংক কার্ড */}
      {resetLink ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-amber-900">🔑 {resetLink.name}-এর পাসওয়ার্ড রিসেট লিংক (১ বার ব্যবহারযোগ্য):</p>
            <button type="button" onClick={() => setResetLink(null)} className="font-semibold text-amber-800 hover:underline">
              বন্ধ করুন
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              readOnly
              value={resetLink.url}
              onFocus={(e) => e.target.select()}
              className="min-w-[220px] flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={() => copyText(resetLink.url, "reset-link")}
              className="rounded-lg bg-amber-700 px-3 py-1.5 font-bold text-white hover:bg-amber-800"
            >
              {copiedKey === "reset-link" ? "✓ কপি হয়েছে" : "কপি"}
            </button>
          </div>
        </div>
      ) : null}

      {/* স্টাফ তালিকা — প্রতি স্টাফের নিজস্ব আলাদা লিংকসহ */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
            <tr>
              <th className="px-4 py-3">নাম ও ইমেইল</th>
              <th className="px-4 py-3">রোল</th>
              <th className="px-4 py-3">ব্যক্তিগত লগইন লিংক</th>
              <th className="px-4 py-3">অবস্থা</th>
              <th className="px-4 py-3 text-right">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => {
              const isSelf = s.id === currentUserId;
              const personalUrl = buildStaffPersonalUrl(baseOrigin, s.id);
              return (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <span>{s.name}</span>
                      {isSelf ? (
                        <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">আপনি</span>
                      ) : null}
                    </div>
                    <p className="font-mono text-xs text-slate-500">{s.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    {isSelf ? (
                      <span className="text-xs font-semibold text-slate-700">{roleLabel(s.role)}</span>
                    ) : (
                      <select
                        value={s.role}
                        disabled={busy === s.id}
                        onChange={(e) => patch(s.id, { role: e.target.value })}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600"
                      >
                        {roles.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <code className="max-w-[230px] truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-teal-800" title={personalUrl}>
                        {personalUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(personalUrl, `u:${s.id}`)}
                        className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100"
                      >
                        {copiedKey === `u:${s.id}` ? "✓ কপি" : "🔗 লিংক কপি"}
                      </button>
                      <a
                        href={personalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                        title="নতুন ট্যাবে খুলুন"
                      >
                        ↗ ওপেন
                      </a>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${s.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                      {s.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={busy === `link:${s.id}`}
                        onClick={() => makeLink(s)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                      >
                        রিসেট লিংক
                      </button>
                      {!isSelf ? (
                        <button
                          type="button"
                          disabled={busy === s.id}
                          onClick={() => patch(s.id, { active: !s.active })}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                            s.active
                              ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {s.active ? "নিষ্ক্রিয়" : "সক্রিয় করুন"}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* নতুন স্টাফ যোগ করার ফর্ম */}
      <form onSubmit={create} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">+ নতুন স্টাফ যোগ করুন</h2>
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, password: genPass() }))}
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            🔑 অটো পাসওয়ার্ড তৈরি
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-bold text-slate-700">স্টাফের নাম *</span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="যেমন: কাউন্টার ১ / ল্যাব টেক"
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-bold text-slate-700">লগইন ইমেইল *</span>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="staff@clinic.com"
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-bold text-slate-700">প্রাথমিক পাসওয়ার্ড (৮+ অক্ষর) *</span>
            <input
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="কমপক্ষে ৮ অক্ষর"
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-bold text-slate-700">রোল / দায়িত্ব *</span>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className={fieldClass}
            >
              {roles.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={busy === "create" || full}
            className="rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
          >
            {busy === "create" ? "তৈরি হচ্ছে..." : "স্টাফ তৈরি ও ব্যক্তিগত লিংক পান"}
          </button>
        </div>
      </form>
    </div>
  );
}
