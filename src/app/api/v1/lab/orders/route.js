import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import { orderView, createManualOrders } from "@/lib/lab/service.js";
import { manualOrderSchema } from "@/lib/validators/lab.js";
import { LAB_STATUSES } from "@/lib/lab/status.js";
import { escapeRegex } from "@/lib/catalog/search.js";
import { isValidDateString } from "@/lib/catalog/schedule.js";

const PENDING = LAB_STATUSES.filter((s) => s !== "delivered");

export const GET = clinicRoute("lab.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 50));
  const filter = {};

  const status = sp.get("status");
  if (status === "pending") filter.status = { $in: PENDING };
  else if (status) {
    if (!LAB_STATUSES.includes(status)) throw badRequest("invalid_status", "স্ট্যাটাস ঠিক নয়");
    filter.status = status;
  }
  const patientId = sp.get("patientId");
  if (patientId) { assertObjectId(patientId); filter.patientId = patientId; }
  const invoiceId = sp.get("invoiceId");
  if (invoiceId) { assertObjectId(invoiceId); filter.invoiceId = invoiceId; }

  const from = sp.get("from");
  const to = sp.get("to");
  if (from || to) {
    if ((from && !isValidDateString(from)) || (to && !isValidDateString(to))) throw badRequest("invalid_date", "তারিখ ঠিক নয়");
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(`${from}T00:00:00+06:00`);
    if (to) filter.createdAt.$lte = new Date(`${to}T23:59:59.999+06:00`);
  }
  const q = (sp.get("q") || "").trim();
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ "patient.name": re }, { "patient.phone": re }, { "patient.patientNo": re }, { invoiceNo: re }, { sampleBarcode: re }, { testName: re }, { testCode: re }];
  }

  const o = scoped(LabOrder, ctx.clinicId);
  const [docs, total] = await Promise.all([
    o.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    o.countDocuments(filter),
  ]);
  return json({ ok: true, orders: docs.map(orderView), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const POST = clinicRoute("lab.entry", async (req, ctx) => {
  const body = manualOrderSchema.parse(await req.json());
  const orders = await createManualOrders(ctx, body);
  return json({ ok: true, orders }, 201);
});
