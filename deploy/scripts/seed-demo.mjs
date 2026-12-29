// ডেমো ডেটা: একটা ক্লিনিক (slug: demo) + অ্যাডমিন + ডাক্তার, টেস্ট, রোগী। বারবার চালালে নতুন করে বানায় না।
//   node deploy/scripts/seed-demo.mjs [--admin-email=demo@example.com] [--admin-password=...] [--force]
// প্রোডাকশনে (NODE_ENV=production) --force ছাড়া চলে না।
import "./_env.mjs";
import mongoose from "mongoose";
import crypto from "node:crypto";
import Clinic from "../../src/lib/models/Clinic.js";
import Doctor from "../../src/lib/models/Doctor.js";
import Test from "../../src/lib/models/Test.js";
import Patient from "../../src/lib/models/Patient.js";
import { scoped } from "../../src/lib/db/scoped.js";
import { nextSequence } from "../../src/lib/db/counter.js";
import { formatPatientNo } from "../../src/lib/patients/number.js";
import { modulesForPlan, limitsForPlan } from "../../src/lib/config/plans.config.js";
import { createUserWithRole, findUserByEmail } from "../../src/lib/clinics.js";
import { endOfDayDhaka, addDaysStr, todayDhakaStr } from "../../src/lib/subscription/period.js";

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=").slice(1).join("=");
if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
  console.error("প্রোডাকশনে ডেমো ডেটা বসানো হচ্ছে না (জেনেশুনে চাইলে --force)");
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "diagnostic_saas" });

if (await Clinic.exists({ slug: "demo" })) {
  console.log("demo ক্লিনিক আগেই আছে, কিছু করা হয়নি");
  await mongoose.disconnect();
  process.exit(0);
}

const adminEmail = (arg("admin-email") || "demo-admin@example.com").toLowerCase();
const generated = !arg("admin-password");
const adminPassword = arg("admin-password") || `Demo-${crypto.randomBytes(5).toString("hex")}9`;
if (await findUserByEmail(adminEmail)) {
  console.error(`${adminEmail} এ অ্যাকাউন্ট আছে, অন্য --admin-email দিন`);
  process.exit(1);
}

const clinic = await Clinic.create({
  name: "ডেমো ডায়াগনস্টিক সেন্টার", slug: "demo", status: "trial", plan: "standard",
  modules: modulesForPlan("standard"), limits: limitsForPlan("standard"),
  contact: { phone: "01700000000", address: "ঢাকা" },
  settings: { invoicePrefix: "DEMO", patientPrefix: "DM" },
  subscription: { startsAt: new Date(), expiresAt: endOfDayDhaka(addDaysStr(todayDhakaStr(), 30)), graceDays: 7 },
});
const cid = String(clinic._id);

await createUserWithRole({ name: "ডেমো অ্যাডমিন", email: adminEmail, password: adminPassword, role: "clinic_admin", clinicId: cid });

const sched = (days) => days.map((day) => ({ day, start: "16:00", end: "20:00", maxSerial: 30 }));
await scoped(Doctor, cid).create([
  { name: "ডা. রহিম উদ্দিন", degrees: "MBBS, FCPS (মেডিসিন)", specialty: "মেডিসিন", visitFee: 80000, schedule: sched([0, 2, 4]), sortOrder: 1 },
  { name: "ডা. ফারহানা আক্তার", degrees: "MBBS, DGO", specialty: "গাইনি", visitFee: 100000, schedule: sched([1, 3]), sortOrder: 2 },
  { name: "ডা. কামরুল হাসান", degrees: "MBBS, MD (শিশু)", specialty: "শিশু", visitFee: 70000, schedule: sched([5, 6]), sortOrder: 3 },
]);

const tests = [
  ["CBC", "ফুল ব্লাড কাউন্ট (CBC)", "হেমাটোলজি", 50000, "রক্ত"],
  ["ESR", "ESR", "হেমাটোলজি", 20000, "রক্ত"],
  ["RBS", "র‍্যান্ডম ব্লাড সুগার", "বায়োকেমিস্ট্রি", 15000, "রক্ত"],
  ["FBS", "ফাস্টিং ব্লাড সুগার", "বায়োকেমিস্ট্রি", 15000, "রক্ত"],
  ["CRE", "সিরাম ক্রিয়েটিনিন", "বায়োকেমিস্ট্রি", 40000, "রক্ত"],
  ["LIPID", "লিপিড প্রোফাইল", "বায়োকেমিস্ট্রি", 120000, "রক্ত"],
  ["TSH", "TSH", "হরমোন", 70000, "রক্ত"],
  ["URINE", "ইউরিন R/E", "প্যাথলজি", 25000, "প্রস্রাব"],
  ["USG-WA", "USG হোল অ্যাবডোমেন", "ইমেজিং", 100000, ""],
  ["XR-CH", "বুকের এক্স-রে", "ইমেজিং", 60000, ""],
].map(([code, name, category, price, sampleType]) => ({ code, name, category, price, sampleType }));
await scoped(Test, cid).create(tests);

const people = [
  ["আব্দুল করিম", 45, "male", "01711000001"], ["সালমা বেগম", 32, "female", "01711000002"],
  ["রফিকুল ইসলাম", 58, "male", "01711000003"], ["নাজমা খাতুন", 27, "female", "01711000004"],
  ["শিশু আরিফ", 6, "male", "01711000005"], ["মোছা. রহিমা", 63, "female", "01711000006"],
  ["তানভীর আহমেদ", 24, "male", "01711000007"], ["শারমিন সুলতানা", 36, "female", "01711000008"],
];
for (const [name, age, gender, phone] of people) {
  const seq = await nextSequence(cid, "patient");
  await scoped(Patient, cid).create({ patientNo: formatPatientNo("DM", seq), patientSeq: seq, name, age, ageUnit: "year", gender, phone, address: "ঢাকা" });
}

console.log("ডেমো ক্লিনিক তৈরি হয়েছে:");
console.log(`  ঠিকানা   : demo.${process.env.ROOT_DOMAIN || "localhost:3000"}`);
console.log(`  ইমেইল    : ${adminEmail}`);
console.log(`  পাসওয়ার্ড: ${adminPassword}${generated ? "  (এলোমেলো, এখনই লিখে রাখুন)" : ""}`);
await mongoose.disconnect();
process.exit(0);
