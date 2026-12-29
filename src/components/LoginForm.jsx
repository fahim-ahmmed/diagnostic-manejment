"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client.js";
import { roleToTargetPath } from "@/lib/portal-links.js";

const ERROR_TEXT = {
  wrong_clinic: "এই অ্যাকাউন্ট এই ক্লিনিকের নয়। সঠিক ক্লিনিকের ঠিকানা দিয়ে লগইন করুন।",
  forbidden: "এই অ্যাকাউন্টে এই পেজের অনুমতি নেই।",
};

export default function LoginForm({
  target = "/dashboard",
  errorCode = "",
  allowedRoles = null,
  expectedUserId = "",
  portalName = "",
  variant = "clinic", // "admin" (dark luxury) | "clinic" (frosted light)
}) {
  const isAdminTheme = variant === "admin";
  // নিরাপত্তার জন্য ইমেইল ও পাসওয়ার্ড কখনোই আগে থেকে বসানো থাকবে না
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState(ERROR_TEXT[errorCode] || "");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      try {
        await authClient.signOut();
      } catch {}

      const { data, error: err } = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (err) {
        setLoading(false);
        setError(err.status === 429 && err.message ? err.message : "ইমেইল বা পাসওয়ার্ড ঠিক নয়।");
        return;
      }

      let user = data?.user || null;
      if (!user || !user.role) {
        const sess = await authClient.getSession();
        user = sess?.data?.user || user;
      }

      const userRole = user?.role || "";
      const userId = String(user?.id || "");

      if (expectedUserId && userId && userId !== String(expectedUserId)) {
        await authClient.signOut().catch(() => {});
        setLoading(false);
        setError("এই লিংকটি অন্য স্টাফের জন্য! দয়া করে আপনার নিজের লগইন লিংক ব্যবহার করুন।");
        return;
      }

      if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
        await authClient.signOut().catch(() => {});
        setLoading(false);
        setError(
          portalName
            ? `এটি "${portalName}" পোর্টাল — আপনার অ্যাকাউন্ট দিয়ে এখানে লগইন করা যাবে না!`
            : "এই পোর্টালে আপনার অ্যাকাউন্টের অনুমতি নেই! সঠিক পোর্টাল ব্যবহার করুন।"
        );
        return;
      }

      let finalTarget = target;
      if (userRole === "super_admin") {
        finalTarget = "/super-admin";
      } else if (userRole) {
        finalTarget = roleToTargetPath(userRole);
      }

      window.location.assign(finalTarget);
    } catch {
      setLoading(false);
      setError("লগইন করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।");
    }
  }

  async function onSignOut() {
    await authClient.signOut().catch(() => {});
    window.location.reload();
  }

  const labelClass = isAdminTheme
    ? "text-xs font-semibold uppercase tracking-wider text-slate-300"
    : "text-xs font-bold tracking-wide text-slate-700";

  const inputClass = isAdminTheme
    ? "w-full rounded-2xl border border-white/10 bg-slate-950/70 py-3.5 pl-11 pr-4 text-sm font-medium text-white placeholder-slate-500 shadow-inner outline-none transition-all duration-200 hover:border-white/20 focus:border-teal-400/70 focus:bg-slate-950/90 focus:ring-4 focus:ring-teal-500/15"
    : "w-full rounded-2xl border border-slate-200/90 bg-white/95 py-3 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15";

  const iconClass = isAdminTheme
    ? "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-teal-400"
    : "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-teal-600";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" autoComplete="off">
      <div className="flex flex-col gap-2">
        <label htmlFor="login-email" className={labelClass}>
          লগইন ইমেইল (ID)
        </label>
        <div className="group relative">
          <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="m4 7 8 6 8-6" />
          </svg>
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="আপনার ইমেইল লিখুন"
            autoComplete="username"
            className={inputClass}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="login-password" className={labelClass}>
          পাসওয়ার্ড
        </label>
        <div className="group relative">
          <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="11" width="16" height="10" rx="2.5" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <input
            id="login-password"
            type={showPass ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="আপনার পাসওয়ার্ড লিখুন"
            autoComplete="current-password"
            className={inputClass + " pr-12"}
          />
          <button
            type="button"
            onClick={() => setShowPass((v) => !v)}
            aria-label={showPass ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
            className={
              isAdminTheme
                ? "absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white"
                : "absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            }
          >
            {showPass ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="2" y1="2" x2="22" y2="22" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className={
            isAdminTheme
              ? "flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-200"
              : "flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
          }
        >
          <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>{error}</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className={
          isAdminTheme
            ? "group mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 via-emerald-500 to-cyan-500 px-5 py-3.5 text-sm font-bold text-slate-950 shadow-[0_14px_34px_-10px_rgba(20,184,166,0.55)] transition-all duration-200 hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            : "group mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-700 to-cyan-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-900/15 transition-all duration-200 hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        }
      >
        {loading ? (
          <>
            <svg viewBox="0 0 24 24" className="h-4 w-4 animate-spin" fill="none" stroke="currentColor" strokeWidth="2.4">
              <circle cx="12" cy="12" r="9" strokeOpacity="0.25" />
              <path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round" />
            </svg>
            <span>যাচাই ও লগইন হচ্ছে...</span>
          </>
        ) : (
          <>
            <span>{isAdminTheme ? "মাদার কন্ট্রোলারে প্রবেশ করুন" : "নিরাপদ লগইন করুন"}</span>
            <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </>
        )}
      </button>

      {errorCode ? (
        <button
          type="button"
          onClick={onSignOut}
          className={
            isAdminTheme
              ? "w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
              : "w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          }
        >
          অন্য অ্যাকাউন্টে যান (সাইন আউট)
        </button>
      ) : null}
    </form>
  );
}
