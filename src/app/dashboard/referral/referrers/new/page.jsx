import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { loadReferrerFormData } from "@/lib/referral/form-data.js";
import ReferrerForm from "@/components/referral/ReferrerForm.jsx";

export const metadata = { title: "নতুন রেফারার" };

export default async function NewReferrerPage() {
  const { clinicId } = await requireClinicPage({ permission: "referral.manage" });
  const data = await loadReferrerFormData(clinicId);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">নতুন রেফারার</h1>
      <ReferrerForm {...data} />
    </div>
  );
}
