"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api.js";
import { ROLE_LABELS } from "@/lib/permissions.js";
import { buildPortalUrl, buildStaffPersonalUrl } from "@/lib/portal-links.js";

const CLINIC_ROLES = ["clinic_admin", "receptionist", "cashier", "lab_tech", "doctor", "accountant", "nurse"];
const fieldClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600";

const ROLE_PORTALS = [
  { slug: "manager", label: "ম্যানেজার পোর্টাল", tone: "border-teal-200 bg-teal-50/70 text-teal-900" },
  { slug: "frontdesk", label: "ফ্রন্টডেস্ক POS", tone: "border-sky-200 bg-sky-50/70 text-sky-900" },
  { slug: "lab", label: "ল্যাব পোর্টাল", tone: "border-violet-200 bg-violet-50/70 text-violet-900" },
];

function genPass() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#";
  let out = "";
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function ClinicStaffPanel({
  clinicId,
  clinicName = "ক্লিনিক",
  loginUrl = "",
  initialStaff = [],
  maxStaff = null,
}) {
  const router = useRouter();
  const [staff, setStaff] = useState(initialStaff);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("receptionist");
  const [error, setError] = useState("");
  const [createdCard, setCreatedCard] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");
  const [loading, setLoading] = useState(false);

  async function copyText(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2200);
    } catch {}
  }

  function buildMessage({ uId, uName, uEmail, uPass, uRole }) {
    const personalUrl = buildStaffPersonalUrl(loginUrl, uId);
    const lines = [
      `🏥 *${clinicName}* — ব্যক্তিগত পোর্টাল লগইন তথ্য`,
      `👤 নাম: ${uName} (${ROLE_LABELS[uRole] || uRole})`,
      `🌐 আপনার লগইন লিংক: ${personalUrl}`,
      `📧 ইমেইল: ${uEmail}`,
    ];
    if (uPass) lines.push(`🔑 পাসওয়ার্ড: ${uPass}`);
    lines.push("ℹ️ লিংকে ঢুকে নিজের ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।");
    return lines.join("\n");
  }

  async function onCreate(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const submitted = { name, email, password, role };
    const r = await apiFetch(`/api/super-admin/clinics/${clinicId}/staff`, {
      method: "POST",
      body: submitted,
    });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    const createdStaff = r.data.staff;
    setStaff((prev) => [...prev, createdStaff]);
    setCreatedCard({
      uId: createdStaff?.id || "",
      uName: submitted.name,
      uEmail: submitted.email,
      uPass: submitted.password,
      uRole: submitted.role,
    });
    setName("");
    setEmail("");
    setPassword("");
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">ক্লিনিকের ম্যানেজার ও স্টাফ পোর্টাল লিংক</h2>
          <p className="text-xs text-slate-500">
            ম্যানেজার, ফ্রন্টডেস্ক POS ও ল্যাবের আলাদা পোর্টাল লিংক এবং প্রতিটি স্টাফের নিজস্ব আলাদা লিংক এখান থেকেই কপি করে দিতে পারবেন।
          </p>
        </div>
        {maxStaff !== null ? (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700">
            সক্রিয় স্টাফ: {staff.filter((s) => s.active).length} / {maxStaff}
          </span>
        ) : null}
      </div>

      {/* ৩টি রোল পোর্টাল লিংক */}
      {loginUrl ? (
        <div className="grid gap-3 md:grid-cols-3">
          {ROLE_PORTALS.map((p) => {
            const url = buildPortalUrl(loginUrl, p.slug);
            return (
              <div key={p.slug} className={`flex flex-col gap-1.5 rounded-xl border p-3 ${p.tone}`}>
                <span className="text-xs font-extrabold">{p.label}</span>
                <input
                  readOnly
                  value={url}
                  onFocus={(e) => e.target.select()}
                  className="w-full rounded-lg border border-white/80 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText(url, `sa-p:${p.slug}`)}
                    className="flex-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                  >
                    {copiedKey === `sa-p:${p.slug}` ? "✓ কপি" : "📋 লিংক কপি"}
                  </button>
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    ↗ ওপেন
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* নতুন ইউজার তৈরির পর হ্যান্ডওভার কার্ড */}
      {createdCard ? (
        <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-emerald-950">
              ✓ "{createdCard.uName}" ({ROLE_LABELS[createdCard.uRole] || createdCard.uRole}) ও তার নিজস্ব লিংক তৈরি হয়েছে!
            </p>
            <button
              type="button"
              onClick={() => setCreatedCard(null)}
              className="text-xs font-semibold text-slate-600 hover:underline"
            >
              বন্ধ করুন
            </button>
          </div>
          <div className="mt-2 grid gap-2 rounded-lg border border-emerald-200 bg-white p-3 font-mono text-xs md:grid-cols-3">
            <div className="break-all">
              <span className="font-sans text-slate-500">ব্যক্তিগত লিংক: </span>
              <b className="text-teal-800">{buildStaffPersonalUrl(loginUrl, createdCard.uId)}</b>
            </div>
            <div><span className="font-sans text-slate-500">ইমেইল: </span><b>{createdCard.uEmail}</b></div>
            <div><span className="font-sans text-slate-500">পাসওয়ার্ড: </span><b>{createdCard.uPass}</b></div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(buildMessage(createdCard), "sa-created")}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              {copiedKey === "sa-created" ? "✓ তথ্য কপি হয়েছে!" : "📋 লিংক ও পাসওয়ার্ড কপি"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(buildMessage(createdCard))}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              💬 হোয়াটসঅ্যাপে পাঠান
            </a>
          </div>
        </div>
      ) : null}

      <form onSubmit={onCreate} className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-semibold text-slate-700">নাম *</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="যেমন: বিল কাউন্টার ১" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-semibold text-slate-700">লগইন ইমেইল *</span>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@clinic.com" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="flex items-center justify-between font-semibold text-slate-700">
            <span>পাসওয়ার্ড *</span>
            <button type="button" onClick={() => setPassword(genPass())} className="text-[11px] text-teal-700 hover:underline">
              🔑 অটো
            </button>
          </span>
          <input required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="কমপক্ষে ৮ অক্ষর" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-semibold text-slate-700">পোর্টাল / রোল</span>
          <select value={role} onChange={(e) => setRole(e.target.value)} className={fieldClass}>
            {CLINIC_ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r] || r}</option>
            ))}
          </select>
        </label>
        <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-bold text-white shadow hover:bg-teal-800 disabled:opacity-50"
          >
            {loading ? "তৈরি হচ্ছে..." : "+ নতুন ইউজার তৈরি ও ব্যক্তিগত লিংক পান"}
          </button>
          {error ? <p role="alert" className="text-xs font-semibold text-rose-600">{error}</p> : null}
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
            <tr>
              <th className="px-4 py-2.5">নাম ও ইমেইল</th>
              <th className="px-4 py-2.5">রোল</th>
              <th className="px-4 py-2.5">ব্যক্তিগত লগইন লিংক</th>
              <th className="px-4 py-2.5">অবস্থা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-5 text-center text-xs text-slate-500">
                  এখনো কোনো ম্যানেজার বা স্টাফ যোগ করা হয়নি।
                </td>
              </tr>
            ) : (
              staff.map((s) => {
                const personalUrl = buildStaffPersonalUrl(loginUrl, s.id);
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-slate-900">{s.name}</p>
                      <p className="font-mono text-xs text-slate-500">{s.email}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-700">
                      {ROLE_LABELS[s.role] || s.role}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <code className="max-w-[230px] truncate rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-teal-800" title={personalUrl}>
                          {personalUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText(personalUrl, `sa-u:${s.id}`)}
                          className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100"
                        >
                          {copiedKey === `sa-u:${s.id}` ? "✓ কপি" : "🔗 লিংক কপি"}
                        </button>
                        <a
                          href={personalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                        >
                          ↗ ওপেন
                        </a>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${s.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                        {s.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
