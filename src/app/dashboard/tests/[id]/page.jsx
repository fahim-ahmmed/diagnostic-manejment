import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Test from "@/lib/models/Test.js";
import TestForm from "@/components/TestForm.jsx";

export const metadata = { title: "টেস্ট এডিট" };

export default async function EditTestPage({ params }) {
  const { clinicId } = await requireClinicPage({ permission: "tests.manage" });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const t = scoped(Test, clinicId);
  const [doc, categories] = await Promise.all([t.findById(id).lean(), t.distinct("category")]);
  if (!doc) notFound();
  const test = JSON.parse(JSON.stringify(serializeDoc(doc)));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{test.name}</h1>
      <TestForm test={test} categories={categories.sort()} />
    </div>
  );
}
