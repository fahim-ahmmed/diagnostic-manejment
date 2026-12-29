import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { loadPublicSmsSettings } from "@/lib/sms/settings-service.js";
import SmsSettingsForm from "@/components/sms/SmsSettingsForm.jsx";

export const metadata = { title: "SMS সেটিংস" };

export default async function SmsSettingsPage() {
  const { clinicId } = await requireClinicPage({ permission: "sms.manage" });
  await connectDB();
  const initial = JSON.parse(JSON.stringify(await loadPublicSmsSettings(clinicId)));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">SMS সেটিংস ও টেমপ্লেট</h1>
        <Link href="/dashboard/sms" className="text-sm text-primary hover:underline">← SMS লগ</Link>
      </div>
      <SmsSettingsForm initial={initial} />
    </div>
  );
}
