import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import PrintBar from "@/components/PrintBar.jsx";
import Code39Barcode from "@/components/lab/Code39Barcode.jsx";
import { formatAge, GENDER_LABELS } from "@/lib/patients/age.js";

export const metadata = { title: "নমুনা লেবেল" };

const SIZES = {
  label: { css: "50mm 30mm", width: "50mm", margin: "1.5mm", bar: 22 },
  thermal58: { css: "58mm auto", width: "58mm", margin: "2mm", bar: 30 },
  thermal80: { css: "80mm auto", width: "80mm", margin: "3mm", bar: 36 },
};

export default async function LabelPage({ params, searchParams }) {
  const { clinicId, clinic } = await requireClinicPage({ permission: "lab.view" });
  const { id } = await params;
  const sp = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const o = await scoped(LabOrder, clinicId).findById(id).lean();
  if (!o) notFound();

  const size = SIZES[sp?.size] ? sp.size : "label";
  const S = SIZES[size];

  return (
    <div>
      <style>{`@page { size: ${S.css}; margin: ${S.margin}; }`}</style>
      <PrintBar
        auto={sp?.auto === "1"}
        backHref={`/dashboard/lab/orders/${id}`}
        backLabel="অর্ডারে ফিরুন"
        extra={
          <span className="flex gap-3 text-sm">
            {Object.keys(SIZES).map((k) => (
              <a key={k} href={`?size=${k}`} className={k === size ? "font-semibold text-primary" : "text-default-600 hover:text-primary"}>
                {k === "label" ? "লেবেল ৫০×৩০" : k === "thermal58" ? "৫৮মিমি" : "৮০মিমি"}
              </a>
            ))}
          </span>
        }
      />
      <div className="mx-auto bg-white p-2 text-black print:p-0" style={{ width: S.width }}>
        <p className="truncate text-center text-[9px] font-bold">{clinic.name}</p>
        <p className="truncate text-[11px] font-semibold">{o.patient?.name}</p>
        <p className="text-[9px]">
          {o.patient?.patientNo} · {formatAge(o.patient?.age, o.patient?.ageUnit)} · {GENDER_LABELS[o.patient?.gender] || ""}
        </p>
        <p className="truncate text-[10px] font-semibold">{o.testName} ({o.testCode})</p>
        <div className="mt-1 flex flex-col items-center">
          <Code39Barcode value={o.sampleBarcode} height={S.bar} unit={0.9} />
          <p className="font-mono text-[10px] leading-none">{o.sampleBarcode}</p>
        </div>
        {o.invoiceNo ? <p className="text-center font-mono text-[8px]">{o.invoiceNo}</p> : null}
      </div>
    </div>
  );
}
