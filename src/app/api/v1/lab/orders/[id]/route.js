import { json } from "@/lib/api.js";
import { notFound } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import LabOrder from "@/lib/models/LabOrder.js";
import { orderView, getParametersForTest, getReportVersion } from "@/lib/lab/service.js";
import { loadInvoiceDue } from "@/lib/lab/invoice-access.js";
import { getLabSettings } from "@/lib/lab/settings.js";

export const GET = clinicRoute("lab.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const doc = await scoped(LabOrder, ctx.clinicId).findById(id).lean();
  if (!doc) throw notFound("lab_order_not_found", "ল্যাব অর্ডার পাওয়া যায়নি");

  const [{ parameters, hasTemplate, templateNote }, latestVersion, invoice, settings] = await Promise.all([
    getParametersForTest(ctx.clinicId, doc.testId),
    getReportVersion(ctx.clinicId, doc._id),
    loadInvoiceDue(ctx.clinicId, doc.invoiceId),
    getLabSettings(ctx.clinicId),
  ]);
  return json({ ok: true, order: orderView(doc), parameters, hasTemplate, templateNote, latestVersion, invoice, settings });
});
