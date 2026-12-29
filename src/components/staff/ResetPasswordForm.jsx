"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "@heroui/react";
import { apiFetch } from "@/lib/client-api.js";
import { validatePassword } from "@/lib/security/password-policy.js";

export default function ResetPasswordForm({ token }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (password !== again) return setError("পাসওয়ার্ড দুবার একই লিখুন");
    const check = validatePassword(password);
    if (!check.ok) return setError(check.message);
    setLoading(true);
    const res = await apiFetch("/api/reset-password", { method: "POST", body: { token, password } });
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="text-sm text-success">পাসওয়ার্ড বদলানো হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।</p>
        <Link href="/login" className="rounded-medium bg-primary px-4 py-2 text-center text-sm text-white">লগইন পেজে যান</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Input type="password" label="নতুন পাসওয়ার্ড" value={password} onValueChange={setPassword} isRequired autoComplete="new-password" description="কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে" />
      <Input type="password" label="আবার লিখুন" value={again} onValueChange={setAgain} isRequired autoComplete="new-password" />
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" color="primary" isLoading={loading}>পাসওয়ার্ড সেট করুন</Button>
    </form>
  );
}
