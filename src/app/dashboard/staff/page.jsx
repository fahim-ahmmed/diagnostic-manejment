import { headers } from "next/headers";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { getStaffService } from "@/lib/staff/index.js";
import { ASSIGNABLE_ROLES } from "@/lib/staff/service.js";
import { ROLE_LABELS } from "@/lib/permissions.js";
import StaffManager from "@/components/staff/StaffManager.jsx";

export const metadata = { title: "স্টাফ ম্যানেজমেন্ট" };
export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const { clinicId, clinic, user } = await requireClinicPage({ permission: "staff.manage" });
  const staffSvc = await getStaffService();
  const staff = await staffSvc.list(clinicId);

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "";
  const proto = hdrs.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  const loginUrl = clinic.customDomain
    ? `https://${clinic.customDomain}/login`
    : host
    ? `${proto}://${host}/login`
    : "/login";

  const props = JSON.parse(JSON.stringify({
    staff,
    maxStaff: clinic.limits?.maxStaff ?? 5,
    currentUserId: user.id,
    clinicName: clinic.name || "ক্লিনিক",
    loginUrl,
    roles: ASSIGNABLE_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] || r })),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">স্টাফ ম্যানেজমেন্ট</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          নতুন স্টাফ তৈরি করুন এবং সাথে সাথেই তাদের লগইন লিংক ও আইডি-পাসওয়ার্ড হোয়াটসঅ্যাপে পাঠিয়ে দিন।
        </p>
      </div>
      <StaffManager {...props} />
    </div>
  );
}
