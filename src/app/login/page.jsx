import { notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context.js";
import { ensureLockedSuperAdmin } from "@/lib/clinics.js";
import LoginForm from "@/components/LoginForm.jsx";

export const metadata = { title: "লগইন" };

export default async function LoginPage({ searchParams }) {
  const sp = await searchParams;
  const { parsed, clinic } = await getTenantContext();

  const isAdmin = parsed.type === "admin";
  const isClinic = parsed.type === "subdomain" || parsed.type === "custom";
  if (isClinic && !clinic) notFound();
  if (!isAdmin && !isClinic) notFound();

  if (isAdmin) {
    await ensureLockedSuperAdmin();

    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050A15] px-4 py-10 text-white selection:bg-teal-500/30">
        {/* Ambient architectural grid & luminous radial halos */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(148,163,184,0.45) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="pointer-events-none absolute -left-32 -top-24 h-[420px] w-[420px] rounded-full bg-teal-500/20 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-32 -right-24 h-[460px] w-[460px] rounded-full bg-cyan-500/15 blur-[130px]" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[320px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/10 blur-[110px]" />

        <div className="relative z-10 w-full max-w-[460px]">
          {/* Top luminous gradient hairline */}
          <div className="mx-auto h-[2px] w-3/4 rounded-full bg-gradient-to-r from-transparent via-teal-400/80 to-transparent" />

          <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-slate-900/75 p-8 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:p-10">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-teal-500/10 to-transparent" />

            <div className="relative mb-8 flex flex-col items-center text-center">
              {/* Executive Shield-Cross Emblem */}
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-teal-400/30 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 shadow-[0_0_40px_-8px_rgba(20,184,166,0.55)] ring-1 ring-white/10">
                <svg viewBox="0 0 24 24" className="h-8 w-8 text-teal-300" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2 4 5v6c0 5.55 3.84 10.74 8 12 4.16-1.26 8-6.45 8-12V5l-8-3z" />
                  <path d="M12 8v8M8 12h8" />
                </svg>
              </div>

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-500/10 px-3.5 py-1 text-[11px] font-bold tracking-wide text-teal-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
                <span>সিঙ্গেল-ওনার লকড · মাদার কন্ট্রোলার</span>
              </div>

              <h1 className="mt-3.5 bg-gradient-to-b from-white to-slate-300 bg-clip-text text-[26px] font-extrabold tracking-tight text-transparent">
                মাদার কন্ট্রোলার পোর্টাল
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                কেন্দ্রীয় SaaS অ্যাডমিনিস্ট্রেশন ও ক্লিনিক কন্ট্রোল প্যানেল
              </p>
            </div>

            <LoginForm
              variant="admin"
              target="/super-admin"
              allowedRoles={["super_admin"]}
              portalName="মাদার কন্ট্রোলার"
              errorCode={sp?.error || ""}
            />

            <div className="mt-7 grid grid-cols-3 gap-2 border-t border-white/10 pt-5 text-center">
              <div className="flex flex-col items-center gap-1 rounded-xl bg-white/[0.03] px-2 py-2">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-teal-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <span className="text-[10px] font-semibold text-slate-400">SSL সুরক্ষিত</span>
              </div>
              <div className="flex flex-col items-center gap-1 rounded-xl bg-white/[0.03] px-2 py-2">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2 4 5v6c0 5.55 3.84 10.74 8 12 4.16-1.26 8-6.45 8-12V5l-8-3z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <span className="text-[10px] font-semibold text-slate-400">সিঙ্গেল ওনার</span>
              </div>
              <div className="flex flex-col items-center gap-1 rounded-xl bg-white/[0.03] px-2 py-2">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-cyan-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="m4.9 4.9 14.2 14.2" />
                </svg>
                <span className="text-[10px] font-semibold text-slate-400">সাইন-আপ বন্ধ</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#9cd6cf] via-[#e3f1ef] to-[#c7dbe6] p-4">
      <div className="pointer-events-none absolute -left-24 top-12 h-80 w-80 rounded-full border border-white/50 bg-white/20 blur-xl" />
      <div className="pointer-events-none absolute -right-20 bottom-10 h-96 w-96 rounded-full border border-white/50 bg-teal-200/30 blur-2xl" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/80 bg-white/85 p-8 shadow-2xl shadow-slate-900/10 backdrop-blur-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-teal-300 shadow-lg ring-4 ring-white/80">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <span className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-800">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            নিরাপদ ক্লিনিক পোর্টাল
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
            {clinic?.name || "ডায়াগনস্টিক সেন্টার"}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            আপনার নির্ধারিত ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন
          </p>
        </div>

        <LoginForm variant="clinic" target="/dashboard" errorCode={sp?.error || ""} />

        <p className="mt-6 text-center text-[11px] font-medium text-slate-400">
          Secure SSL Connection · Multi-Tenant Diagnostic SaaS
        </p>
      </div>
    </main>
  );
}
