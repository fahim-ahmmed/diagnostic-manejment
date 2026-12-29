"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@heroui/react";

export default function SetupForm() {
  const router = useRouter();
  const [form, setForm] = useState({ token: "", name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await fetch("/api/setup/super-admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.issues?.map((i) => i.message).join(", ") || data.message || "সেটআপ করা যায়নি");
      return;
    }
    router.push("/login");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Input label="সেটআপ টোকেন (.env এর SETUP_TOKEN)" type="password" value={form.token} onValueChange={set("token")} isRequired />
      <Input label="আপনার নাম" value={form.name} onValueChange={set("name")} isRequired />
      <Input label="ইমেইল" type="email" value={form.email} onValueChange={set("email")} isRequired />
      <Input label="পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)" type="password" value={form.password} onValueChange={set("password")} isRequired />
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" color="primary" isLoading={loading}>Super Admin তৈরি করুন</Button>
    </form>
  );
}
