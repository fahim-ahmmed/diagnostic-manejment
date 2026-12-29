import { apiRoute, json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { connectDB } from "@/lib/db/connect.js";
import { requireClinicContext } from "@/lib/tenant/guards.js";
import PaymentRequest from "@/lib/models/PaymentRequest.js";
import { PLANS, BILL_TOPUP_PACKS } from "@/lib/config/plans.config.js";

export const POST = apiRoute(async (req) => {
  const { clinicId, clinic } = await requireClinicContext({ roles: ["clinic_admin"] });
  const body = await req.json();

  const senderPhone = String(body.senderPhone || "").trim();
  const trxId = String(body.trxId || "").trim();
  const method = ["bkash", "nagad", "bank", "cash"].includes(body.method) ? body.method : "bkash";
  const requestType = body.requestType === "bill_topup" ? "bill_topup" : "plan_renew";

  if (senderPhone.length < 6) throw badRequest("invalid_phone", "সঠিক প্রেরক মোবাইল নম্বর দিন");
  if (trxId.length < 4) throw badRequest("invalid_trx", "সঠিক TrxID / রেফারেন্স নম্বর দিন");

  let plan = body.plan && PLANS[body.plan] ? body.plan : clinic.plan;
  let months = Math.max(1, Math.min(12, Number(body.months) || 1));
  let extraBills = 0;
  let amountBdt = 0;

  if (requestType === "bill_topup") {
    const pack = BILL_TOPUP_PACKS.find((p) => p.id === body.packId || p.bills === Number(body.extraBills));
    extraBills = pack ? pack.bills : Math.max(50, Math.min(5000, Number(body.extraBills) || 100));
    amountBdt = pack ? pack.priceBdt : Math.round(extraBills * 2);
    months = 1;
    plan = clinic.plan;
  } else {
    amountBdt = Number(body.amountBdt) || (PLANS[plan]?.priceBdt || 990) * months;
  }

  await connectDB();
  const doc = await PaymentRequest.create({
    clinicId,
    clinicName: clinic.name,
    requestType,
    extraBills,
    plan,
    amountBdt,
    months,
    method,
    senderPhone,
    trxId,
    note: String(body.note || "").trim(),
    status: "pending",
  });

  return json({ ok: true, request: JSON.parse(JSON.stringify(doc)) }, 201);
});
