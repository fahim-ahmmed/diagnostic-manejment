import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { listBeds, listWards } from "@/lib/inpatient/service.js";
import WardBedManager from "@/components/inpatient/WardBedManager.jsx";

export const metadata = { title: "ওয়ার্ড ও বেড ব্যবস্থাপনা" };

export default async function WardsBedsPage() {
  const { clinicId, role } = await requireClinicPage({ permission: "inpatient.view" });
  const canManage = hasPermission(role, "inpatient.manage");
  await connectDB();
  const [wards, beds] = await Promise.all([listWards(clinicId), listBeds(clinicId)]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ওয়ার্ড ও বেড ব্যবস্থাপনা</h1>
        <Link href="/dashboard/inpatient" className="text-sm text-primary hover:underline">← ভর্তি বোর্ডে ফিরুন</Link>
      </div>
      <WardBedManager wards={JSON.parse(JSON.stringify(wards))} beds={JSON.parse(JSON.stringify(beds))} canManage={canManage} />
    </div>
  );
}
