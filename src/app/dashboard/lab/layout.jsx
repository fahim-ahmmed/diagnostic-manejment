import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";

// ল্যাবের সব পেজে: মডিউল চালু + lab.view লাগে
export default async function LabLayout({ children }) {
  const { role } = await requireClinicPage({ permission: "lab.view" });
  const links = [
    { href: "/dashboard/lab", label: "ওয়ার্কলিস্ট", show: true },
    { href: "/dashboard/lab/new", label: "হাতে অর্ডার", show: hasPermission(role, "lab.entry") },
    { href: "/dashboard/lab/templates", label: "টেস্ট টেমপ্লেট", show: true },
    { href: "/dashboard/lab/verify", label: "রিপোর্ট যাচাই", show: true },
  ].filter((l) => l.show);

  return (
    <div className="flex flex-col gap-6">
      <nav className="no-print flex flex-wrap gap-4 border-b border-default-200 pb-3 text-sm" aria-label="ল্যাব মেনু">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="text-default-700 hover:text-primary">{l.label}</Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
