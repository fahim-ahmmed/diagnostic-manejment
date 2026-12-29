import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import TestForm from "@/components/TestForm.jsx";

export const metadata = { title: "নতুন টেস্ট" };

export default async function NewTestPage() {
  const { clinicId } = await requireClinicPage({ permission: "tests.manage" });
  await connectDB();
  const categories = (await scoped(Test, clinicId).distinct("category")).sort();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">নতুন টেস্ট</h1>
      <TestForm categories={categories} />
    </div>
  );
}
