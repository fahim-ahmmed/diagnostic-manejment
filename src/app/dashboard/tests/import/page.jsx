import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import CsvImportCard from "@/components/CsvImportCard.jsx";
import MasterImport from "@/components/MasterImport.jsx";

export const metadata = { title: "টেস্ট ইমপোর্ট" };

export default async function ImportTestsPage() {
  await requireClinicPage({ permission: "tests.manage" });
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">টেস্ট ইমপোর্ট</h1>
      <MasterImport />
      <CsvImportCard
        endpoint="/api/v1/tests/import"
        exportUrl="/api/v1/tests/export"
        title="CSV/Excel থেকে ইমপোর্ট"
        description="নিজের টেস্ট ও দামের তালিকা একসাথে তুলুন। একই কোড থাকলে আপডেট হবে, তাই বর্তমান তালিকা এক্সপোর্ট করে Excel এ দাম বদলে আবার ইমপোর্ট করলেই একসাথে দাম বদলানো যায়।"
      />
    </div>
  );
}
