import { connectDB } from "@/lib/db/connect.js";
import { getPlatformSettings } from "@/lib/models/PlatformSetting.js";
import SuperAdminSettingsView from "@/components/SuperAdminSettingsView.jsx";

export const metadata = { title: "বিকাশ/নগদ ও সাপোর্ট — Zen CodeX" };

export default async function PlatformSettingsPage() {
  await connectDB();
  const settings = await getPlatformSettings();
  return <SuperAdminSettingsView initial={settings} />;
}
