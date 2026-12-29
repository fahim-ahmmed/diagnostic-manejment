import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { visibleSettingsLinks } from "@/lib/nav.config.js";
import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import SettingsForm from "@/components/SettingsForm.jsx";

export const metadata = { title: "সেটিংস ও কাস্টমাইজেশন" };

export default async function SettingsPage() {
  const { clinicId, clinic, role } = await requireClinicPage({ permission: "settings.manage" });
  const links = visibleSettingsLinks(clinic, role);
  await connectDB();
  const c = await Clinic.findById(clinicId).lean();
  const initial = JSON.parse(
    JSON.stringify({ contact: c.contact || {}, theme: c.theme || {}, settings: c.settings || {} })
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ক্লিনিক সেটিংস ও কাস্টমাইজেশন</h1>
        <p className="mt-1 text-sm text-slate-500">
          লোগো, ইনভয়েস ও বিলিং ডিজাইন, ল্যাব রিপোর্ট PDF প্যাড, ওয়ার্ড-বেড নীতি এবং সব কনফিগারেশন এখান থেকে এডিট করুন।
        </p>
      </div>

      {links.length ? (
        <nav className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="মডিউল সেটিংস">
          {links.map((l) => (
            <Link
              key={l.id}
              href={l.href}
              className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-teal-600 hover:bg-teal-50/40 hover:text-teal-800"
            >
              <span>{l.label}</span>
              <span className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-700">→</span>
            </Link>
          ))}
        </nav>
      ) : null}

      <SettingsForm initial={initial} />
    </div>
  );
}
