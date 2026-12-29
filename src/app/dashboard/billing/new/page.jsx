import mongoose from "mongoose";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { serializeDoc } from "@/lib/serialize.js";
import { hasPermission } from "@/lib/permissions.js";
import Doctor from "@/lib/models/Doctor.js";
import Patient from "@/lib/models/Patient.js";
import Test from "@/lib/models/Test.js";
import TestPackage from "@/lib/models/TestPackage.js";
import Referrer from "@/lib/models/Referrer.js";
import Appointment from "@/lib/models/Appointment.js";
import Invoice from "@/lib/models/Invoice.js";
import { getBillingSettings } from "@/lib/billing/settings.js";
import POSBillingCounter from "@/components/billing/POSBillingCounter.jsx";

export const metadata = { title: "POS বিলিং কাউন্টার" };

async function loadPrefill(clinicId, clinic, appointmentId) {
  const none = { patient: null, appointmentId: null, visit: null, warning: "" };
  if (!appointmentId) return none;
  if (!mongoose.isValidObjectId(appointmentId)) return { ...none, warning: "সিরিয়ালের লিংক ঠিক নয়।" };
  if (clinic.modules?.opd !== true) return { ...none, warning: "সিরিয়াল মডিউল চালু নেই।" };

  const appt = await scoped(Appointment, clinicId).findById(appointmentId).lean();
  if (!appt || appt.status === "cancelled") return none;

  const patientDoc = await scoped(Patient, clinicId).findById(appt.patientId).lean();
  if (!patientDoc) return none;
  const patient = serializeDoc(patientDoc);

  const dup = await scoped(Invoice, clinicId)
    .findOne({ appointmentId: appt._id, status: "active", "items.type": "visit" })
    .select("invoiceNo")
    .lean();
  if (dup) {
    return { patient, appointmentId: String(appt._id), visit: null, warning: "" };
  }
  return {
    patient,
    appointmentId: String(appt._id),
    visit: { doctorId: String(appt.doctorId), doctorName: appt.doctorName || "", fee: appt.fee || 0 },
    warning: "",
  };
}

export default async function NewInvoicePage({ searchParams }) {
  const { clinicId, clinic, role } = await requireClinicPage({ permission: "billing.create" });
  const sp = await searchParams;
  await connectDB();

  const [testDocs, packageDocs, doctorDocs, referrerDocs, settings, prefill] = await Promise.all([
    scoped(Test, clinicId).find({ active: true }).select("code name category price").sort({ category: 1, name: 1 }).lean(),
    scoped(TestPackage, clinicId).find({ active: true }).select("name description price testIds").sort({ name: 1 }).lean(),
    scoped(Doctor, clinicId).find({ active: true }).select("name visitFee").sort({ sortOrder: 1, name: 1 }).lean(),
    scoped(Referrer, clinicId).find({ active: true }).select("name type").sort({ name: 1 }).lean(),
    getBillingSettings(clinicId),
    loadPrefill(clinicId, clinic, sp?.appointmentId),
  ]);

  const tests = testDocs.map((t) => ({
    id: String(t._id),
    code: t.code || "",
    name: t.name || "",
    category: t.category || "অন্যান্য",
    price: Number(t.price) || 0,
  }));
  const packages = packageDocs.map((p) => ({
    id: String(p._id),
    name: p.name || "",
    description: p.description || "",
    price: Number(p.price) || 0,
    testCount: (p.testIds || []).length,
  }));
  const doctors = doctorDocs.map((d) => ({ id: String(d._id), name: d.name, visitFee: d.visitFee || 0 }));
  const referrers = referrerDocs.map((r) => ({ id: String(r._id), name: r.name, type: r.type }));

  return (
    <POSBillingCounter
      tests={tests}
      packages={packages}
      doctors={doctors}
      referrers={referrers}
      taxPercent={Number(clinic.settings?.taxPercent) || 0}
      canDiscount={hasPermission(role, "billing.discount")}
      canPay={hasPermission(role, "billing.pay")}
      canPrint={hasPermission(role, "billing.print")}
      settings={JSON.parse(JSON.stringify(settings))}
      prefill={JSON.parse(JSON.stringify(prefill))}
    />
  );
}
