import { notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context.js";
import { connectDB } from "@/lib/db/connect.js";
import { isResetTokenUsable } from "@/lib/staff/reset.js";
import ResetPasswordForm from "@/components/staff/ResetPasswordForm.jsx";

export const metadata = { title: "নতুন পাসওয়ার্ড" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ params }) {
  const { token } = await params;
  const { clinic } = await getTenantContext();
  if (!clinic) notFound();
  await connectDB();
  const usable = await isResetTokenUsable(clinic.id, token);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <header>
        <h1 className="text-2xl font-semibold" style={{ color: clinic.theme?.primaryColor }}>{clinic.name}</h1>
        <p className="text-sm text-default-500">নতুন পাসওয়ার্ড সেট করুন</p>
      </header>
      {usable ? (
        <ResetPasswordForm token={token} />
      ) : (
        <p role="alert" className="rounded-medium border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          এই লিংকের মেয়াদ শেষ হয়েছে বা আগেই ব্যবহার হয়েছে। ক্লিনিক অ্যাডমিনের কাছে নতুন লিংক চান।
        </p>
      )}
    </main>
  );
}
