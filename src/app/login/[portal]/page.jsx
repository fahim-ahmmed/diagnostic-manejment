import { notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context.js";
import { PORTAL_CONFIG } from "@/lib/portal-links.js";
import LoginForm from "@/components/LoginForm.jsx";

export async function generateMetadata({ params }) {
  const { portal } = await params;
  const cfg = PORTAL_CONFIG[portal];
  return { title: cfg ? cfg.title : "লগইন" };
}

export default async function PortalLoginPage({ params, searchParams }) {
  const { portal } = await params;
  const sp = await searchParams;
  const cfg = PORTAL_CONFIG[portal];
  if (!cfg) notFound();

  const { parsed, clinic } = await getTenantContext();
  const isClinic = parsed.type === "subdomain" || parsed.type === "custom";
  if (!isClinic || !clinic) notFound();

  const brand = (clinic.name || "CL").trim().slice(0, 2).toUpperCase();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-100 via-sky-50/50 to-slate-200 px-4 py-12">
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blue-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-teal-400/15 blur-3xl" />

      <div className={`relative w-full max-w-md rounded-3xl border border-white/80 border-t-4 ${cfg.accentBorder} bg-white/95 p-8 shadow-2xl shadow-slate-900/10 backdrop-blur`}>
        <header className="mb-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-xs font-extrabold text-white shadow">
              {brand}
            </div>
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-extrabold ${cfg.badgeClass}`}>
              {cfg.badge}
            </span>
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900" style={{ color: clinic?.theme?.primaryColor || undefined }}>
            {clinic.name}
          </h1>
          <p className="mt-1 text-sm font-bold text-slate-700">{cfg.title}</p>
          <p className="mt-0.5 text-xs text-slate-500">{cfg.subtitle}</p>
        </header>

        <LoginForm
          target={cfg.target}
          allowedRoles={cfg.roles}
          portalName={cfg.title}
          errorCode={sp?.error || ""}
        />
      </div>
    </main>
  );
}
