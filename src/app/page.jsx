import { redirect, notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Doctor from "@/lib/models/Doctor.js";
import Test from "@/lib/models/Test.js";
import TestPackage from "@/lib/models/TestPackage.js";
import { mergeWebsiteConfig } from "@/lib/website/defaults.js";
import PublicClinicSite from "@/components/website/PublicClinicSite.jsx";

export async function generateMetadata() {
  const { parsed, clinic } = await getTenantContext();
  if ((parsed.type === "subdomain" || parsed.type === "custom") && clinic) {
    return { title: clinic.name };
  }
  return { title: "মাদার কন্ট্রোলার" };
}

export default async function HomePage() {
  const { parsed, clinic, user } = await getTenantContext();

  if (parsed.type === "admin" || parsed.type === "root") redirect("/super-admin");

  if (parsed.type === "subdomain" || parsed.type === "custom") {
    if (!clinic) notFound();

    // প্রিমিয়াম পাবলিক ওয়েবসাইট চালু থাকলে হোমপেজে ("/") সরাসরি ক্লিনিকের পাবলিক সাইট দেখাবে!
    const config = mergeWebsiteConfig(clinic);
    if (config.enabled) {
      await connectDB();
      const clinicId = clinic._id;
      const [doctorDocs, testDocs, packageDocs] = await Promise.all([
        scoped(Doctor, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).limit(50).lean(),
        scoped(Test, clinicId).find({ active: true }).select("code name category price reportTime").sort({ category: 1, name: 1 }).limit(200).lean(),
        scoped(TestPackage, clinicId).find({ active: true }).select("name description price testIds").sort({ name: 1 }).limit(30).lean(),
      ]);

      const clinicProp = JSON.parse(JSON.stringify({ name: clinic.name, contact: clinic.contact || {}, theme: clinic.theme || {} }));
      const doctors = doctorDocs.map((d) => ({
        id: String(d._id),
        name: d.name,
        degrees: d.degrees || "",
        specialty: d.specialty || "",
        photo: d.photo || "",
        visitFee: Number(d.visitFee) || 0,
        schedule: JSON.parse(JSON.stringify(d.schedule || [])),
      }));
      const tests = testDocs.map((t) => ({
        id: String(t._id),
        code: t.code || "",
        name: t.name || "",
        category: t.category || "অন্যান্য",
        price: Number(t.price) || 0,
        reportTime: t.reportTime || "",
      }));
      const packages = packageDocs.map((p) => ({
        id: String(p._id),
        name: p.name || "",
        description: p.description || "",
        price: Number(p.price) || 0,
        testCount: (p.testIds || []).length,
      }));

      return <PublicClinicSite clinic={clinicProp} config={config} doctors={doctors} tests={tests} packages={packages} />;
    }

    redirect(user ? "/dashboard" : "/login");
  }

  redirect("/super-admin");
}
