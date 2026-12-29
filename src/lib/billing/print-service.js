// প্রিন্ট লগ (সার্ভার): প্রতিটা প্রিন্টে printCount বাড়ে, PrintLog লেখা হয়; রিপ্রিন্টে অনুমতি লাগে
import mongoose from "mongoose";
import { forbidden, notFound } from "../errors.js";
import { scoped } from "../db/scoped.js";
import { writeAudit } from "../audit.js";
import { hasPermission } from "../permissions.js";
import Invoice from "../models/Invoice.js";
import PrintLog from "../models/PrintLog.js";
import { PAPER_SIZES } from "./template-config.js";
import { PRINT_COPY_TYPES } from "./constants.js";
import { assertBillingEnabled } from "./service.js";

export async function logPrint(ctx, invoiceId, { copies, paper } = {}) {
  assertBillingEnabled(ctx);
  if (!mongoose.isValidObjectId(invoiceId)) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");
  const inv = scoped(Invoice, ctx.clinicId);

  // প্রথম প্রিন্টে billing.print যথেষ্ট; আগে ছাপা হয়ে থাকলে (রিপ্রিন্ট) billing.reprint লাগে — পরমাণবিকভাবে যাচাই
  const canReprint = hasPermission(ctx.role, "billing.reprint");
  const filter = canReprint ? { _id: invoiceId } : { _id: invoiceId, printCount: 0 };
  const updated = await inv.findOneAndUpdate(filter, { $inc: { printCount: 1 } }, { new: true }).lean();
  if (!updated) {
    if (!(await inv.countDocuments({ _id: invoiceId }))) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");
    throw forbidden("reprint_not_allowed", "পুনরায় প্রিন্ট করার অনুমতি আপনার নেই");
  }

  const printNo = updated.printCount;
  const isReprint = printNo > 1;
  const cleanCopies = Array.isArray(copies) ? PRINT_COPY_TYPES.filter((c) => copies.includes(c)) : [];
  await scoped(PrintLog, ctx.clinicId).create({
    invoiceId: updated._id,
    invoiceNo: updated.invoiceNo,
    printNo,
    isReprint,
    copies: cleanCopies,
    paper: PAPER_SIZES.includes(paper) ? paper : undefined,
    templateVersion: updated.templateVersion,
    userId: ctx.user?.id,
    userName: ctx.user?.name,
  });
  if (isReprint) {
    await writeAudit(ctx, {
      action: "invoice.reprint",
      entity: "invoice",
      entityId: updated._id,
      after: { printNo },
      note: `${updated.invoiceNo} পুনরায় প্রিন্ট`,
    });
  }
  return { printCount: printNo, isReprint };
}
