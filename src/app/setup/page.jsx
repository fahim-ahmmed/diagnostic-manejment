import { redirect } from "next/navigation";

export const metadata = { title: "মাদার কন্ট্রোলার" };

export default function SetupPage() {
  redirect("/login");
}
