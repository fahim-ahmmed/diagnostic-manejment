"use client";
import { useState } from "react";
import { Button, Input } from "@heroui/react";
import { authClient } from "@/lib/auth-client.js";
import { validatePassword } from "@/lib/security/password-policy.js";

// নিজের পাসওয়ার্ড বদলানো (Better Auth এর changePassword)। সফল হলে অন্য সব ডিভাইসের সেশন বাতিল।
export default function ChangePasswordForm({ email = "" }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setDone(false);
    if (next !== again) return setError("নতুন পাসওয়ার্ড দুবার একই লিখুন");
    if (next === current) return setError("নতুন পাসওয়ার্ড আগেরটার মতো হতে পারবে না");
    const check = validatePassword(next, { email });
    if (!check.ok) return setError(check.message);

    setLoading(true);
    const { error: err } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setLoading(false);
    if (err) {
      setError(err.status === 429 ? "অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন" : "বর্তমান পাসওয়ার্ড ঠিক নয় বা পাসওয়ার্ড বদলানো যায়নি");
      return;
    }
    setCurrent(""); setNext(""); setAgain("");
    setDone(true);
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-4 rounded-medium border border-default-200 bg-white p-5">
      <Input type="password" label="বর্তমান পাসওয়ার্ড" value={current} onValueChange={setCurrent} isRequired autoComplete="current-password" />
      <Input type="password" label="নতুন পাসওয়ার্ড" value={next} onValueChange={setNext} isRequired autoComplete="new-password" description="কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে" />
      <Input type="password" label="নতুন পাসওয়ার্ড আবার" value={again} onValueChange={setAgain} isRequired autoComplete="new-password" />
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {done ? <p role="status" className="text-sm text-success">পাসওয়ার্ড বদলানো হয়েছে। অন্য ডিভাইসে লগইন থাকলে সেগুলো বের হয়ে গেছে।</p> : null}
      <Button type="submit" color="primary" isLoading={loading}>পাসওয়ার্ড বদলান</Button>
    </form>
  );
}
