import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Clinic from "@/lib/models/Clinic.js";
import Doctor from "@/lib/models/Doctor.js";
import Test from "@/lib/models/Test.js";
import TestPackage from "@/lib/models/TestPackage.js";
import { mergeWebsiteConfig } from "@/lib/website/defaults.js";
import WebsiteCustomizer from "@/components/website/WebsiteCustomizer.jsx";

export const metadata = { title: "পাবলিক ওয়েবসাইট" };

export default async function WebsiteSettingsPage() {
  const { clinicId } = await requireClinicPage({ permission: "settings.manage" });
  await connectDB();

  const clinicDoc = await Clinic.findById(clinicId).lean();
  const isPremium = clinicDoc?.plan === "premium";

  // নন-প্রিমিয়াম ক্লিনিকের জন্য আকর্ষণীয় প্রিমিয়াম আপগ্রেড গেট স্ক্রিন
  if (!isPremium) {
    return (
      <div className="mx-auto max-w-4xl py-2">
        <div className="overflow-hidden rounded-3xl border border-amber-300/70 bg-white shadow-lg shadow-slate-900/5">
          <div className="border-b border-slate-100 bg-gradient-to-b from-amber-50/60 via-white to-white px-6 py-8 text-center sm:px-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z" />
              </svg>
              PRO · প্রিমিয়াম আপগ্রেড
            </span>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              আপনার ক্লিনিকের নিজস্ব অফিশিয়াল ওয়েবসাইট চালু করুন
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
              আপনার বর্তমান প্যাকেজে পাবলিক ওয়েবসাইট সুবিধাটি অন্তর্ভুক্ত নেই। প্রিমিয়াম প্যাকেজে আপগ্রেড করলে আপনার ক্লিনিকের নিজস্ব প্রফেশনাল ওয়েবসাইট সাথে সাথেই চালু হবে।
            </p>

            {/* ৪টি মূল ফিচার কার্ড (ইমেজ ৩-এর মতো) */}
            <div className="mt-7 grid gap-3.5 text-left sm:grid-cols-2">
              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">নিজস্ব ডোমেইন ও SSL</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    আপনার ক্লিনিকের নিজস্ব ডোমেইন যুক্ত করে নিরাপদ HTTPS ওয়েবসাইট চালান।
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="4" width="18" height="17" rx="2" />
                    <path d="M8 2v4M16 2v4M3 10h18" />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">লাইভ ডাক্তার ও টেস্ট মূল্য তালিকা</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    রোগীরা ঘরে বসেই ডাক্তারদের সময়সূচি, চেম্বার ফি ও সব টেস্টের দাম দেখতে পারবে।
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">নো-কোড কালার ও সেকশন কাস্টমাইজার</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    কোনো কোড ছাড়াই ক্লিনিকের ব্র্যান্ড কালার, ব্যানার, অফার ও সেকশন সাজান।
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3z" />
                    <path d="M9.5 12l2 2 3.5-3.5" />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">২৪/৭ রোগীর আস্থা ও তথ্য</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    হেলথ চেকআপ প্যাকেজ, জরুরি হটলাইন ও গুগল ম্যাপ লোকেশন ২৪ ঘণ্টা অনলাইনে।
                  </p>
                </div>
              </div>
            </div>

            {/* মিনি প্রিভিউ কার্ড */}
            <div className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-100 via-teal-50/50 to-sky-50 p-5">
              <div className="mx-auto max-w-lg rounded-xl border border-white bg-white/90 p-5 text-left shadow-md backdrop-blur">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="text-xs font-extrabold text-teal-800">{clinicDoc?.name || "আপনার ক্লিনিক"}</span>
                  <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    অনলাইন প্রিভিউ
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="h-14 rounded-lg bg-slate-100/90" />
                  <div className="h-14 rounded-lg bg-teal-50/90" />
                  <div className="h-14 rounded-lg bg-sky-50/90" />
                </div>
              </div>
            </div>

            {/* প্রাইমারি আপগ্রেড CTA বাটন */}
            <div className="mt-7 flex flex-col items-center gap-2">
              <Link
                href="/dashboard/subscription"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-7 py-3.5 text-sm font-extrabold text-white shadow-md shadow-teal-700/20 transition hover:bg-teal-800"
              >
                <span>প্রিমিয়াম প্যাকেজে আপগ্রেড করুন →</span>
              </Link>
              <p className="text-xs text-slate-400">
                সরাসরি সাবস্ক্রিপশন ও বিলিং পেজে নিয়ে যাবে
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const [doctorDocs, testDocs, packageDocs] = await Promise.all([
    scoped(Doctor, clinicId).find({ active: true }).sort({ sortOrder: 1, name: 1 }).limit(30).lean(),
    scoped(Test, clinicId).find({ active: true }).select("code name category price reportTime").sort({ category: 1, name: 1 }).limit(120).lean(),
    scoped(TestPackage, clinicId).find({ active: true }).select("name description price testIds").sort({ name: 1 }).limit(20).lean(),
  ]);

  const clinic = JSON.parse(JSON.stringify({
    name: clinicDoc?.name || "",
    contact: clinicDoc?.contact || {},
    theme: clinicDoc?.theme || {},
  }));
  const initialConfig = mergeWebsiteConfig(clinicDoc);
  const doctors = doctorDocs.map((d) => ({
    id: String(d._id),
    name: d.name,
    degrees: d.degrees || "",
    specialty: d.specialty || "",
    photo: d.photo || "",
    visitFee: Number(d.visitFee) || 0,
    schedule: d.schedule || [],
  }));
  const tests = testDocs.map((t) => ({
    id: String(t._id),
    code: t.code || "",
    name: t.name || "",
    category: t.category || "",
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

  return (
    <WebsiteCustomizer
      clinic={clinic}
      initialConfig={initialConfig}
      doctors={doctors}
      tests={tests}
      packages={packages}
    />
  );
}
