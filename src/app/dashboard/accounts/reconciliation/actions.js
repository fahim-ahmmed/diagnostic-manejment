"use server";
// রিকনসিলিয়েশন সার্ভার অ্যাকশন: চালানো ও অমিলের কারণ জমা। ফর্ম থেকে সরাসরি।
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors.js";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { runReconciliation, saveReconciliationReason } from "@/lib/accounts/reconciliation-service.js";

const BASE = "/dashboard/accounts/reconciliation";
const back = (params) => `${BASE}?${new URLSearchParams(params)}`;

export async function runReconciliationAction(formData) {
  const ctx = await requireClinicPage({ permission: "accounts.manage" });
  const date = String(formData.get("date") || "").trim();
  let target;
  try {
    await connectDB();
    const rec = await runReconciliation(ctx, { date: date || undefined, source: "manual" });
    target = back({ date: rec.date });
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    target = back({ error: err.message });
  }
  revalidatePath(BASE);
  redirect(target);
}

export async function saveReasonAction(formData) {
  const ctx = await requireClinicPage({ permission: "accounts.manage" });
  const id = String(formData.get("id") || "");
  const reason = String(formData.get("reason") || "");
  const date = String(formData.get("date") || "");
  let target;
  try {
    await connectDB();
    await saveReconciliationReason(ctx, id, reason);
    target = back({ date });
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    target = back({ date, error: err.message });
  }
  revalidatePath(BASE);
  redirect(target);
}
