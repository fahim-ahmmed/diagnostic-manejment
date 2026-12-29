import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { getPlatformSettings } from "@/lib/models/PlatformSetting.js";
import { serializeClinic } from "@/lib/tenant/resolve.js";
import { getStaffService } from "@/lib/staff/index.js";
import ClinicForm from "@/components/ClinicForm.jsx";
import ClinicStaffPanel from "@/components/ClinicStaffPanel.jsx";

export const metadata = { title: "ক্লিনিক এডিট" };

export default async function EditClinicPage({ params }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const [doc, settings] = await Promise.all([
    Clinic.findById(id).lean(),
    getPlatformSettings(),
  ]);
  if (!doc) notFound();

  const clinic = JSON.parse(JSON.stringify(serializeClinic(doc)));
  const staffSvc = await getStaffService();
  const staff = JSON.parse(JSON.stringify(await staffSvc.list(clinic.id)));
  const rootDomain = settings.mainDomain || "";
  const loginUrl = clinic.customDomain
    ? `https://${clinic.customDomain}/login`
    : rootDomain
    ? `https://${clinic.slug}.${rootDomain}/login`
    : `http://${clinic.slug}.localhost:3000/login`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-slate-900">{clinic.name}</h1>
        <a
          href={loginUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
        >
          ক্লিনিক লগইন লিংক: {loginUrl} ↗
        </a>
      </div>
      <ClinicStaffPanel
        clinicId={clinic.id}
        clinicName={clinic.name}
        loginUrl={loginUrl}
        initialStaff={staff}
        maxStaff={clinic.limits?.maxStaff ?? null}
      />
      <ClinicForm mode="edit" clinic={clinic} rootDomain={rootDomain} serverIp={settings.serverIp || ""} />
    </div>
  );
}
