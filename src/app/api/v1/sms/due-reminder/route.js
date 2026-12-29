import { json } from "@/lib/api.js";
import { notFound, badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import { writeAudit } from "@/lib/audit.js";
import { dueReminderSchema } from "@/lib/validators/sms.js";
import { InvoiceView } from "@/lib/analytics/sources.js";
import { loadSmsSettings } from "@/lib/sms/settings-service.js";
import { getProvider } from "@/lib/sms/providers/index.js";
import { buildDueReminderSms, SKIP_REASON_BN } from "@/lib/sms/events-build.js";
import { sendSms } from "@/lib/sms/service.js";

// বিলিং তালিকার লিংক থেকে ম্যানুয়ালি বাকির রিমাইন্ডার SMS
export const POST = clinicRoute("sms.manage", async (req, ctx) => {
  const { invoiceId } = dueReminderSchema.parse(await req.json());
  const invoice = await scoped(InvoiceView, ctx.clinicId).findById(invoiceId).lean();
  if (!invoice) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");

  const settings = await loadSmsSettings(ctx.clinicId);
  const sms = buildDueReminderSms(invoice, settings);
  if (!sms.ok) throw badRequest(sms.reason, SKIP_REASON_BN[sms.reason] || "পাঠানো যাবে না");

  const res = await sendSms(ctx, { ...sms, provider: getProvider(settings), throwOnNoCredits: true });
  await writeAudit(ctx, {
    action: "sms.due_reminder",
    entity: "invoice",
    entityId: invoiceId,
    after: { to: sms.to, status: res.status },
    note: res.ok ? "রিমাইন্ডার পাঠানো হয়েছে" : res.error,
  });
  if (!res.ok) throw badRequest(res.errorCode || "send_failed", res.error || "পাঠানো যায়নি");
  return json({ ok: true, status: res.status, balance: res.balanceAfter });
});
