import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import ClinicNotice from "@/lib/models/ClinicNotice.js";
import SuperAdminNoticesView from "@/components/SuperAdminNoticesView.jsx";

export const metadata = { title: "নোটিশ সেন্টার — Zen CodeX" };

export default async function NoticesPage({ searchParams }) {
  const sp = await searchParams;
  await connectDB();
  const [rawClinics, rawNotices] = await Promise.all([
    Clinic.find().select("name").sort({ name: 1 }).lean(),
    ClinicNotice.find().sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  const clinics = rawClinics.map((c) => ({ id: String(c._id), name: c.name }));
  const notices = rawNotices.map((n) => ({
    id: String(n._id),
    targetType: n.targetType,
    clinicName: n.clinicName,
    title: n.title,
    message: n.message,
    severity: n.severity,
  }));

  return (
    <SuperAdminNoticesView
      clinics={clinics}
      notices={notices}
      initialClinicId={String(sp?.clinicId || "")}
    />
  );
}
