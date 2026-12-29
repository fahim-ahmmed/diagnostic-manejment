import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { getReferrer } from "@/lib/referral/service.js";
import { loadReferrerFormData } from "@/lib/referral/form-data.js";
import ReferrerForm from "@/components/referral/ReferrerForm.jsx";

export const metadata = { title: "রেফারার এডিট" };

export default async function EditReferrerPage({ params }) {
  const { clinicId } = await requireClinicPage({ permission: "referral.manage" });
  const { id } = await params;
  const [r, data] = await Promise.all([getReferrer(clinicId, id), loadReferrerFormData(clinicId)]);
  const referrer = JSON.parse(JSON.stringify({
    id: String(r._id), name: r.name, phone: r.phone, type: r.type, doctorId: r.doctorId ? String(r.doctorId) : "", active: r.active, note: r.note,
    commissionRule: r.commissionRule ?? {},
  }));
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">রেফারার এডিট: {r.name}</h1>
      <ReferrerForm referrer={referrer} {...data} />
    </div>
  );
}
