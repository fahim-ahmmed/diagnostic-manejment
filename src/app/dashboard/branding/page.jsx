import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import BrandingStudio from "@/components/BrandingStudio.jsx";

export const metadata = { title: "লোগো ও প্রিন্ট প্যাড ডিজাইন" };

export default async function BrandingPage() {
  const { clinicId, clinic } = await requireClinicPage({ permission: "settings.manage" });
  await connectDB();
  const c = await Clinic.findById(clinicId).lean();
  const initial = JSON.parse(
    JSON.stringify({
      contact: c.contact || {},
      theme: c.theme || {},
      settings: c.settings || {},
    })
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">লোগো ও প্রিন্ট প্যাড ডিজাইন</h1>
        <p className="mt-1 text-sm text-slate-500">
          এখান থেকে ক্লিনিকের লোগো, নিজস্ব প্যাডের ছবি এবং বিল ও ল্যাব রিপোর্ট প্রিন্টের ডিজাইন সেট করুন।
        </p>
      </div>
      <BrandingStudio clinicName={clinic.name} initial={initial} />
    </div>
  );
}
