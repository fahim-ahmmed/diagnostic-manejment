import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { EXPORT_DATASETS } from "@/lib/ops/export-spec.js";

export const metadata = { title: "ডেটা এক্সপোর্ট" };

const LABEL = { patients: "রোগী", invoices: "ইনভয়েস", payments: "পেমেন্ট", tests: "টেস্ট", doctors: "ডাক্তার", commissions: "কমিশন" };

export default async function ExportPage() {
  await requireClinicPage({ permission: "settings.manage" });
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">ডেটা এক্সপোর্ট</h1>
      <div className="flex max-w-xl flex-col gap-4 rounded-medium border border-default-200 bg-white p-5 text-sm">
        <p>আপনার ক্লিনিকের সব ডেটার CSV কপি একটা ZIP ফাইলে নামবে। এক্সেলে খুললে বাংলা ঠিক দেখাবে।</p>
        <ul className="list-disc pl-5 text-default-700">
          {EXPORT_DATASETS.map((d) => <li key={d.key}>{LABEL[d.key] || d.key} ({d.file})</li>)}
        </ul>
        <p className="text-default-500">
          টাকার ঘরে পয়সা ও টাকা দুটোই থাকে। ফাইলে রোগীর তথ্য আছে, তাই নিরাপদ জায়গায় রাখুন। প্রতিটা এক্সপোর্ট অডিট লগে লেখা হয়,
          আর ১০ মিনিটে সর্বোচ্চ ৩ বার করা যায়।
        </p>
        <a href="/api/v1/export" className="w-fit rounded-medium bg-primary px-4 py-2 text-white">ZIP ডাউনলোড করুন</a>
      </div>
    </div>
  );
}
