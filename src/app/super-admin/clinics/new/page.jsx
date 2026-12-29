import { connectDB } from "@/lib/db/connect.js";
import { getPlatformSettings } from "@/lib/models/PlatformSetting.js";
import ClinicForm from "@/components/ClinicForm.jsx";

export const metadata = { title: "নতুন ক্লিনিক তৈরি" };

export default async function NewClinicPage() {
  await connectDB();
  const settings = await getPlatformSettings();
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">নতুন ক্লিনিক অনবোর্ডিং</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          প্যাকেজ, ক্লিনিকের তথ্য, নিজস্ব ডোমেইন, ম্যানেজার এবং প্রাথমিক স্টাফ—সব এক ফর্ম থেকেই সেটআপ করুন।
        </p>
      </div>
      <ClinicForm
        mode="create"
        rootDomain={settings.mainDomain || ""}
        serverIp={settings.serverIp || ""}
      />
    </div>
  );
}
