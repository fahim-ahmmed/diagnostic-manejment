import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { getCommissionSettings } from "@/lib/referral/service.js";
import CommissionSettingsForm from "@/components/referral/CommissionSettingsForm.jsx";

export const metadata = { title: "কমিশন নীতি" };

export default async function CommissionSettingsPage() {
  const { clinicId, clinic } = await requireClinicPage({ permission: "settings.manage" });
  if (clinic.modules?.referral !== true) notFound(); // settings.* এর মডিউল-গার্ড নেই, তাই নিজে
  const settings = await getCommissionSettings(clinicId);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">কমিশন নীতি</h1>
        <Link href="/dashboard/settings" className="text-sm text-primary hover:underline">← সেটিংস</Link>
      </div>
      <CommissionSettingsForm initial={settings} />
    </div>
  );
}
