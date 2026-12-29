import { notFound, redirect } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context.js";
import { superAdminExists } from "@/lib/clinics.js";
import LoginForm from "@/components/LoginForm.jsx";

export const metadata = { title: "লগইন" };

export default async function LoginPage({ searchParams }) {
  const sp = await searchParams;
  const { parsed, clinic } = await getTenantContext();

  const isAdmin = parsed.type === "admin";
  const isClinic = parsed.type === "subdomain" || parsed.type === "custom";
  if (isClinic && !clinic) notFound();
  if (!isAdmin && !isClinic) notFound();
  if (isAdmin && !(await superAdminExists())) redirect("/setup");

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
            {isAdmin ? "সুপার অ্যাডমিন পোর্টাল" : "নিরাপদ ক্লিনিক পোর্টাল"}
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
            {isAdmin ? "মাদার কন্ট্রোলার" : clinic?.name || "ডায়াগনস্টিক সেন্টার"}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isAdmin ? "সিস্টেম ম্যানেজমেন্ট লগইন" : "আপনার নির্ধারিত ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন"}
          </p>
        </div>

        <LoginForm target={isAdmin ? "/super-admin" : "/dashboard"} errorCode={sp?.error || ""} />

        <p className="mt-6 text-center text-[11px] font-medium text-slate-400">
          Secure SSL Connection · Multi-Tenant Diagnostic SaaS
        </p>
      </div>
    </main>
  );
}
