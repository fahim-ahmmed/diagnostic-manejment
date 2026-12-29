import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import ChangePasswordForm from "@/components/security/ChangePasswordForm.jsx";

export const metadata = { title: "পাসওয়ার্ড পরিবর্তন" };

export default async function PasswordPage() {
  const { user } = await requireClinicPage(); // যেকোনো লগইন করা স্টাফ
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">পাসওয়ার্ড পরিবর্তন</h1>
      <ChangePasswordForm email={user.email} />
    </div>
  );
}
