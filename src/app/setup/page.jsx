import { redirect, notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context.js";
import { superAdminExists } from "@/lib/clinics.js";
import SetupForm from "@/components/SetupForm.jsx";

export const metadata = { title: "প্রথম সেটআপ" };

export default async function SetupPage() {
  const { parsed } = await getTenantContext();
  if (parsed.type !== "admin" && parsed.type !== "root") notFound();
  if (await superAdminExists()) redirect("/login");

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <header>
        <h1 className="text-2xl font-semibold">প্রথম সেটআপ</h1>
        <p className="text-sm text-default-500">Super Admin অ্যাকাউন্ট একবারই তৈরি করা যায়।</p>
      </header>
      <SetupForm />
    </main>
  );
}
