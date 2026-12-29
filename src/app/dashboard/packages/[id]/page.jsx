import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import TestPackage from "@/lib/models/TestPackage.js";
import { serializePackage } from "@/lib/catalog/packages.js";
import PackageForm from "@/components/PackageForm.jsx";
import { loadPickerTests } from "../picker.js";

export const metadata = { title: "প্যাকেজ এডিট" };

export default async function EditPackagePage({ params }) {
  const { clinicId } = await requireClinicPage({ permission: "tests.manage" });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const [doc, tests] = await Promise.all([
    scoped(TestPackage, clinicId).findById(id).lean(),
    loadPickerTests(scoped(Test, clinicId)),
  ]);
  if (!doc) notFound();
  const pkg = JSON.parse(JSON.stringify(serializePackage(doc)));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{pkg.name}</h1>
      <PackageForm pkg={pkg} tests={tests} />
    </div>
  );
}
