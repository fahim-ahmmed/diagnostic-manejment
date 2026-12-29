// রেফারার ফর্মের জন্য ডাক্তার/টেস্ট/ক্যাটাগরির তালিকা (সার্ভার)
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import Doctor from "../models/Doctor.js";
import Test from "../models/Test.js";
import { PACKAGE_CATEGORY, VISIT_CATEGORY, SERVICE_CATEGORY } from "./commission.js";

export async function loadReferrerFormData(clinicId) {
  await connectDB();
  const [doctors, tests] = await Promise.all([
    scoped(Doctor, clinicId).find({}).select("name").sort({ name: 1 }).lean(),
    scoped(Test, clinicId).find({ active: true }).select("code name category").sort({ category: 1, name: 1 }).lean(),
  ]);
  const categories = [...new Set(tests.map((t) => t.category).filter(Boolean)), PACKAGE_CATEGORY, VISIT_CATEGORY, SERVICE_CATEGORY];
  return JSON.parse(JSON.stringify({
    doctors: doctors.map((d) => ({ id: String(d._id), name: d.name })),
    tests: tests.map((t) => ({ id: String(t._id), code: t.code, name: t.name, category: t.category })),
    categories,
  }));
}

