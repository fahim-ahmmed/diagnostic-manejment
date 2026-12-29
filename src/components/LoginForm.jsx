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
  allowedRoles = null, // যেমন: ["receptionist", "cashier"] বা ["clinic_admin"]
  expectedUserId = "", // ব্যক্তিগত স্টাফ লিংকের (/login/staff/[id]) জন্য নির্দিষ্ট ইউজার আইডি
  portalName = "",
}) {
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
      // একই ব্রাউজারে আগের কোনো সেশন (যেমন অ্যাডমিন বা অন্য স্টাফ) থাকলে আগে পুরোপুরি ক্লিয়ার করি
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

      // সদ্য লগইন হওয়া ইউজারের আসল রোল ও আইডি যাচাই করি
      let user = data?.user || null;
      if (!user || !user.role) {
        const sess = await authClient.getSession();
        user = sess?.data?.user || user;
      }

      const userRole = user?.role || "";
      const userId = String(user?.id || "");

      // ১) ব্যক্তিগত স্টাফ লিংক হলে — অন্য কারো ইমেইল দিয়ে লগইন ব্লক
      if (expectedUserId && userId && userId !== String(expectedUserId)) {
        await authClient.signOut().catch(() => {});
        setLoading(false);
        setError("এই লিংকটি অন্য স্টাফের জন্য! দয়া করে আপনার নিজের লগইন লিংক ব্যবহার করুন।");
        return;
      }

      // ২) পোর্টাল রোল মিলছে কিনা যাচাই — ফ্রন্টডেস্ক লিংকে অ্যাডমিন বা অ্যাডমিন লিংকে ফ্রন্টডেস্ক ব্লক
      if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
        await authClient.signOut().catch(() => {});
        setLoading(false);
        setError(
          portalName
            ? `এটি "${portalName}" লিংক — আপনার অ্যাকাউন্ট দিয়ে এখানে লগইন করা যাবে না! আপনার নিজের পোর্টাল লিংক ব্যবহার করুন।`
            : "এই পোর্টাল লিংকে আপনার অ্যাকাউন্টের অনুমতি নেই! সঠিক পোর্টাল লিংক ব্যবহার করুন।"
        );
        return;
      }

      // ৩) ইউজারের আসল রোল অনুযায়ী সঠিক পেজে হার্ড-রিডাইরেক্ট (যাতে পুরনো ক্যাশ বা আগের সাইডবার কখনোই না আসে)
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

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" autoComplete="off">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-semibold text-slate-700">লগইন ইমেইল (ID) *</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="আপনার ইমেইল লিখুন"
          autoComplete="username"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-semibold text-slate-700">পাসওয়ার্ড *</span>
        <div className="relative">
          <input
            type={showPass ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="আপনার পাসওয়ার্ড লিখুন"
            autoComplete="current-password"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-16 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
          />
          <button
            type="button"
            onClick={() => setShowPass((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            {showPass ? "লুকান" : "দেখুন"}
          </button>
        </div>
      </label>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="mt-1 w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
      >
        {loading ? "যাচাই ও লগইন হচ্ছে..." : "লগইন করুন"}
      </button>

      {errorCode ? (
        <button
          type="button"
          onClick={onSignOut}
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          অন্য অ্যাকাউন্টে যান (সাইন আউট)
        </button>
      ) : null}
    </form>
  );
}
