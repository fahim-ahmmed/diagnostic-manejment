import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { notFound } from "next/navigation";
import { getBillingSettings } from "@/lib/billing/settings.js";
import BillingSettingsForm from "@/components/billing/BillingSettingsForm.jsx";

export const metadata = { title: "বিলিং নীতি" };

export default async function BillingSettingsPage() {
  // settings.manage এর নিজের মডিউল নেই, তাই billing মডিউল বন্ধ থাকলে এখানে স্পষ্টভাবে 404 (গার্ডের ক্রম: মডিউল → অনুমতি)
  const { clinicId, clinic } = await requireClinicPage({ permission: "settings.manage" });
  if (clinic.modules?.billing !== true) notFound();
  const settings = await getBillingSettings(clinicId);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">বিলিং নীতি (ডিসকাউন্ট, প্রিন্ট)</h1>
        <Link href="/dashboard/settings" className="text-sm text-primary hover:underline">সেটিংসে ফিরুন</Link>
      </div>
      <BillingSettingsForm initial={JSON.parse(JSON.stringify(settings))} />
    </div>
  );
}
