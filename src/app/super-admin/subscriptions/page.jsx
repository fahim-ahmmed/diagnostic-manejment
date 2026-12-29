import { connectDB } from "@/lib/db/connect.js";
import Clinic from "@/lib/models/Clinic.js";
import SubscriptionPayment from "@/lib/models/SubscriptionPayment.js";
import PaymentRequest from "@/lib/models/PaymentRequest.js";
import { serializeClinic } from "@/lib/tenant/resolve.js";
import { classifySubscription } from "@/lib/subscription/status.js";
import SuperAdminPaymentsView from "@/components/SuperAdminPaymentsView.jsx";

export const metadata = { title: "পেমেন্ট ও আয় — Zen CodeX" };

export default async function SubscriptionsPaymentsPage() {
  await connectDB();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [rawClinics, rawPayments, rawPending] = await Promise.all([
    Clinic.find().sort({ createdAt: -1 }).lean(),
    SubscriptionPayment.find().sort({ createdAt: -1 }).limit(100).lean(),
    PaymentRequest.find({ status: "pending" }).sort({ createdAt: -1 }).lean(),
  ]);

  const clinicMap = new Map(rawClinics.map((c) => [String(c._id), c.name]));

  const unpaidClinics = [];
  for (const doc of rawClinics) {
    const c = serializeClinic(doc);
    const sub = classifySubscription(c, now, 7);
    if (["expired", "grace", "upcoming"].includes(sub.state) || c.status === "trial") {
      unpaidClinics.push({
        id: c.id,
        name: c.name,
        plan: c.plan,
        daysLeft: sub.daysLeft,
        expiresAt: c.subscription?.expiresAt || null,
      });
    }
  }

  let thisMonthTotalBdt = 0;
  let allTimeTotalBdt = 0;
  const byMonth = new Map();

  const payments = rawPayments.map((p) => {
    const bdt = Math.round((Number(p.amount) || 0) / 100);
    allTimeTotalBdt += bdt;
    const dt = new Date(p.createdAt);
    if (dt >= monthStart) thisMonthTotalBdt += bdt;
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const prev = byMonth.get(ym) || { month: ym, totalBdt: 0, count: 0 };
    prev.totalBdt += bdt;
    prev.count += 1;
    byMonth.set(ym, prev);

    return {
      id: String(p._id),
      clinicId: String(p.clinicId),
      clinicName: clinicMap.get(String(p.clinicId)) || "ক্লিনিক",
      amountBdt: bdt,
      method: p.method,
      txnRef: p.txnRef || "",
      periodStart: p.periodStart,
      periodEnd: p.periodEnd,
      createdAt: p.createdAt,
    };
  });

  const monthlySummary = Array.from(byMonth.values()).slice(0, 6);

  const pendingRequests = rawPending.map((r) => ({
    id: String(r._id),
    clinicId: String(r.clinicId),
    clinicName: r.clinicName || clinicMap.get(String(r.clinicId)) || "ক্লিনিক",
    requestType: r.requestType || "plan_renew",
    extraBills: Number(r.extraBills || 0),
    plan: r.plan,
    amountBdt: r.amountBdt,
    months: r.months,
    method: r.method,
    senderPhone: r.senderPhone,
    trxId: r.trxId,
    createdAt: r.createdAt,
  }));

  return (
    <SuperAdminPaymentsView
      pendingRequests={JSON.parse(JSON.stringify(pendingRequests))}
      payments={JSON.parse(JSON.stringify(payments))}
      unpaidClinics={JSON.parse(JSON.stringify(unpaidClinics))}
      monthlySummary={monthlySummary}
      thisMonthTotalBdt={thisMonthTotalBdt}
      allTimeTotalBdt={allTimeTotalBdt}
    />
  );
}
