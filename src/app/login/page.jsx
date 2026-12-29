import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-session.js";
import { resolveTenantFromRequest } from "@/lib/tenant/resolve.js";
import { defaultPathForRole } from "@/lib/permissions.js";
import LoginForm from "@/components/LoginForm.jsx";

export const metadata = { title: "লগইন" };

export default async function LoginPage() {
  const session = await getSession();
  if (session?.user) {
    redirect(defaultPathForRole(session.user.role));
  }
  const tenant = await resolveTenantFromRequest();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#9cd6cf] via-[#e3f1ef] to-[#c7dbe6] p-4">
      <div className="pointer-events-none absolute -left-24 top-12 h-80 w-80 rounded-full border border-white/50 bg-white/20 blur-xl" />
      <div className="pointer-events-none absolute -right-20 bottom-10 h-96 w-96 rounded-full border border-white/50 bg-teal-200/30 blur-2xl" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/80 bg-white/85 p-8 shadow-2xl shadow-slate-900/10 backdrop-blur-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-2xl text-teal-300 shadow-lg ring-4 ring-white/80">
            ✚
          </div>
          <span className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-800 border border-sky-100">
            🔒 নিরাপদ ক্লিনিক পোর্টাল
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
            {tenant?.name || "ডায়াগনস্টিক সেন্টার"}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            আপনার নির্ধারিত ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন
          </p>
        </div>

        <LoginForm />

        <p className="mt-6 text-center text-[11px] font-medium text-slate-400">
          Secure SSL Connection · Multi-Tenant Diagnostic SaaS
        </p>
      </div>
    </main>
  );
}
