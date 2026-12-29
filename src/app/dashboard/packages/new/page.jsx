import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import PackageForm from "@/components/PackageForm.jsx";
import { loadPickerTests } from "../picker.js";

export const metadata = { title: "নতুন প্যাকেজ" };

export default async function NewPackagePage() {
  const { clinicId } = await requireClinicPage({ permission: "tests.manage" });
  await connectDB();
  const tests = await loadPickerTests(scoped(Test, clinicId));
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">নতুন প্যাকেজ</h1>
      <PackageForm tests={tests} />
    </div>
  );
}
