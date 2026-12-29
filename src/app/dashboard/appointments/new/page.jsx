import mongoose from "mongoose";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import Doctor from "@/lib/models/Doctor.js";
import Patient from "@/lib/models/Patient.js";
import BookingForm from "@/components/BookingForm.jsx";
import { todayDhaka, addDays } from "@/lib/opd/dates.js";

export const metadata = { title: "নতুন সিরিয়াল" };

export default async function NewAppointmentPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "opd.book" });
  const sp = await searchParams;
  await connectDB();

  const docs = await scoped(Doctor, clinicId)
    .find({ active: true })
    .select("name degrees specialty visitFee")
    .sort({ sortOrder: 1, name: 1 })
    .lean();
  const doctors = docs.map((d) => ({
    id: String(d._id), name: d.name, specialty: d.specialty || "", visitFee: d.visitFee || 0,
  }));

  let prefill = null;
  if (sp?.patientId && mongoose.isValidObjectId(sp.patientId)) {
    const p = await scoped(Patient, clinicId).findById(sp.patientId).lean();
    if (p) prefill = JSON.parse(JSON.stringify(serializeDoc(p)));
  }

  const today = todayDhaka();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">নতুন সিরিয়াল</h1>
      {doctors.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">
          সক্রিয় কোনো ডাক্তার নেই। আগে “ডাক্তার” মেনু থেকে ডাক্তার ও শিডিউল যোগ করুন।
        </p>
      ) : (
        <BookingForm
          doctors={doctors}
          today={today}
          maxDate={addDays(today, 60)}
          prefillPatient={prefill}
          canCreatePatient={hasPermission(role, "patients.manage")}
        />
      )}
    </div>
  );
}
