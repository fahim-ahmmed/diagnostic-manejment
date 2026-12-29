import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import TestTemplate from "@/lib/models/TestTemplate.js";
import TestTemplateForm from "@/components/lab/TestTemplateForm.jsx";

export const metadata = { title: "টেস্ট টেমপ্লেট এডিট" };

export default async function EditTemplatePage({ params }) {
  const { clinicId } = await requireClinicPage({ permission: "lab.approve" });
  const { testId } = await params;
  if (!mongoose.isValidObjectId(testId)) notFound();
  await connectDB();
  const test = await scoped(Test, clinicId).findById(testId).select("code name category").lean();
  if (!test) notFound();
  const tpl = await scoped(TestTemplate, clinicId).findOne({ testId }).lean();

  const data = JSON.parse(
    JSON.stringify({
      test: { id: String(test._id), code: test.code, name: test.name },
      template: tpl ? { parameters: tpl.parameters, note: tpl.note || "" } : null,
    })
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{data.test.name} <span className="font-mono text-base text-default-500">{data.test.code}</span></h1>
        <p className="mt-1 text-sm text-default-500">ফলাফল এন্ট্রির ঘর ও রেফারেন্স রেঞ্জ। এটা বদলালে আগের অনুমোদিত রিপোর্ট বদলায় না।</p>
      </div>
      <TestTemplateForm test={data.test} template={data.template} />
    </div>
  );
}
