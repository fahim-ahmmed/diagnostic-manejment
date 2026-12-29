import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import VerifyForm from "@/components/lab/VerifyForm.jsx";

export const metadata = { title: "রিপোর্ট যাচাই" };

export default async function VerifyPage() {
  await requireClinicPage({ permission: "lab.view" });
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">রিপোর্ট যাচাই</h1>
        <p className="mt-1 text-sm text-default-500">রিপোর্টের নিচে ছাপা যাচাই কোড (যেমন ABCD-2345) দিলে এই ক্লিনিকের অনুমোদিত রিপোর্টের সাথে মিলিয়ে দেখা যায়।</p>
      </div>
      <VerifyForm />
    </div>
  );
}
