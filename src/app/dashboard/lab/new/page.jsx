import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import ManualOrderForm from "@/components/lab/ManualOrderForm.jsx";
import { getLabSettings } from "@/lib/lab/settings.js";

export const metadata = { title: "হাতে ল্যাব অর্ডার" };

export default async function ManualOrderPage() {
  const { clinicId } = await requireClinicPage({ permission: "lab.entry" });
  await connectDB();
  const settings = await getLabSettings(clinicId);
  const docs = settings.allowManualOrders
    ? await scoped(Test, clinicId).find({ active: true }).select("code name").sort({ category: 1, name: 1 }).lean()
    : [];
  const tests = docs.map((t) => ({ id: String(t._id), code: t.code, name: t.name }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">হাতে ল্যাব অর্ডার</h1>
        <p className="mt-1 text-sm text-default-500">ইনভয়েস ছাড়া অর্ডার (বাইরের নমুনা বা বিলিং চালুর আগে)। ইনভয়েস থেকে আসা অর্ডার নিজে তৈরি হয়।</p>
      </div>
      {settings.allowManualOrders ? (
        <ManualOrderForm tests={tests} />
      ) : (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">হাতে অর্ডার বন্ধ আছে (ল্যাব সেটিংস)।</p>
      )}
    </div>
  );
}
