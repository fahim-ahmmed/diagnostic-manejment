import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Doctor from "@/lib/models/Doctor.js";
import DoctorForm from "@/components/DoctorForm.jsx";

export const metadata = { title: "ডাক্তার এডিট" };

export default async function EditDoctorPage({ params }) {
  const { clinicId } = await requireClinicPage({ permission: "doctors.manage" });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const doc = await scoped(Doctor, clinicId).findById(id).lean();
  if (!doc) notFound();
  const doctor = JSON.parse(JSON.stringify(serializeDoc(doc)));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{doctor.name}</h1>
      <DoctorForm doctor={doctor} />
    </div>
  );
}
