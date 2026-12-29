import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import Invoice from "@/lib/models/Invoice.js";
import PaymentRequest from "@/lib/models/PaymentRequest.js";
import { getPlatformSettings } from "@/lib/models/PlatformSetting.js";
import { classifySubscription } from "@/lib/subscription/status.js";
import { addDaysStr, dhakaDateOf } from "@/lib/subscription/period.js";
import { getClinicBillQuota, getDhakaMonthKey } from "@/lib/config/plans.config.js";
import SubscriptionPortal from "@/components/SubscriptionPortal.jsx";

export const metadata = { title: "সাবস্ক্রিপশন ও প্যাকেজ" };

export default async function SubscriptionPage() {
  const { clinicId, clinic } = await requireClinicPage();
  await connectDB();

  const monthKey = getDhakaMonthKey();
  const [platformSettings, reqs, usedBillsThisMonth] = await Promise.all([
    getPlatformSettings(),
    PaymentRequest.find({ clinicId }).sort({ createdAt: -1 }).limit(8).lean(),
    scoped(Invoice, clinicId).countDocuments({ status: "active", date: { $regex: `^${monthKey}` } }),
  ]);

  const subInfo = classifySubscription(clinic, new Date(), 7);
  const exp = clinic?.subscription?.expiresAt;
  const nextRenewDate = exp ? addDaysStr(dhakaDateOf(exp), 1) : null;
  const billQuota = getClinicBillQuota(clinic, monthKey);

  const recentRequests = reqs.map((r) => ({
    id: String(r._id),
    requestType: r.requestType || "plan_renew",
    extraBills: Number(r.extraBills || 0),
    plan: r.plan,
    method: r.method,
    trxId: r.trxId,
    amountBdt: r.amountBdt,
    status: r.status,
  }));

  return (
    <SubscriptionPortal
      clinic={JSON.parse(JSON.stringify(clinic))}
      subInfo={subInfo}
      nextRenewDate={nextRenewDate}
      platformSettings={platformSettings}
      recentRequests={recentRequests}
      billUsage={{ used: usedBillsThisMonth, ...billQuota }}
    />
  );
}
