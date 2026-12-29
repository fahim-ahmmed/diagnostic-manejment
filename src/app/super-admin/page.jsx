import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import { serializeClinic } from "@/lib/tenant/resolve.js";
import { classifySubscription } from "@/lib/subscription/status.js";
import SuperAdminControlCenter from "@/components/SuperAdminControlCenter.jsx";

export const metadata = { title: "ক্লিনিক সমূহ — Zen CodeX" };

export default async function ClinicsPage() {
  await connectDB();
  const now = new Date();
  const rawClinics = await Clinic.find().sort({ createdAt: -1 }).lean();

  const clinics = rawClinics.map((doc) => {
    const c = serializeClinic(doc);
    const sub = classifySubscription(c, now, 7);
    let uiState = sub.state;
    if (c.status === "trial" && sub.allowed && sub.state !== "expired" && sub.state !== "grace") {
      uiState = "trial";
    }
    return { ...c, uiState, daysLeft: sub.daysLeft };
  });

  return (
    <SuperAdminControlCenter
      clinics={JSON.parse(JSON.stringify(clinics))}
      rootDomain={process.env.ROOT_DOMAIN || ""}
    />
  );
}
