import { requireSuperAdminPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import PaymentRequest from "@/lib/models/PaymentRequest.js";
import SuperAdminSidebar from "@/components/SuperAdminSidebar.jsx";

export const metadata = {
  title: "Zen CodeX — মাদার কন্ট্রোলার",
  icons: { icon: "/zencodex-logo.jpg" },
};

export default async function SuperAdminLayout({ children }) {
  const { user } = await requireSuperAdminPage();
  let pendingCount = 0;
  try {
    await connectDB();
    pendingCount = await PaymentRequest.countDocuments({ status: "pending" });
  } catch {
    pendingCount = 0;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SuperAdminSidebar userName={user.name || "Super Admin"} pendingCount={pendingCount} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
