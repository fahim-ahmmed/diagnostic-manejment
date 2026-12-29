// পড়ার কোয়েরি (সার্ভার): তালিকা ও বিস্তারিত। সব scoped()।
import { badRequest, notFound } from "../errors.js";
import { scoped } from "../db/scoped.js";
import mongoose from "mongoose";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import Adjustment from "../models/Adjustment.js";
import PrintLog from "../models/PrintLog.js";
import { buildInvoiceFilter, LIST_PAGE_SIZE } from "./filters.js";
import { serializeInvoice, serializePayment } from "./serialize.js";

export async function listInvoices(clinicId, raw = {}) {
  const { filter, page, error } = buildInvoiceFilter(raw);
  if (error) throw badRequest("invalid_filter", error);
  const inv = scoped(Invoice, clinicId);
  const [docs, total] = await Promise.all([
    inv
      .find(filter)
      .select("-items")
      .sort({ date: -1, invoiceSeq: -1 })
      .skip((page - 1) * LIST_PAGE_SIZE)
      .limit(LIST_PAGE_SIZE)
      .lean(),
    inv.countDocuments(filter),
  ]);
  return { invoices: docs.map(serializeInvoice), total, page, pages: Math.max(1, Math.ceil(total / LIST_PAGE_SIZE)) };
}

/** বিস্তারিত: ইনভয়েস, পেমেন্ট/রিফান্ড, সংশোধনের তালিকা, শেষ প্রিন্ট লগ */
export async function getInvoiceDetail(clinicId, id) {
  if (!mongoose.isValidObjectId(id)) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");
  const doc = await scoped(Invoice, clinicId).findById(id).lean();
  if (!doc) throw notFound("invoice_not_found", "ইনভয়েস পাওয়া যায়নি");
  const [payments, adjustments, printLogs] = await Promise.all([
    scoped(Payment, clinicId).find({ invoiceId: doc._id }).sort({ createdAt: 1, _id: 1 }).lean(),
    scoped(Adjustment, clinicId).find({ invoiceId: doc._id }).sort({ createdAt: 1 }).lean(),
    scoped(PrintLog, clinicId).find({ invoiceId: doc._id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  return {
    invoice: serializeInvoice(doc),
    payments: payments.map(serializePayment),
    adjustments: adjustments.map((a) => ({
      id: String(a._id),
      type: a.type,
      amount: a.amount,
      reason: a.reason,
      byName: a.byName || "",
      createdAt: a.createdAt,
    })),
    printLogs: printLogs.map((l) => ({
      id: String(l._id),
      printNo: l.printNo,
      isReprint: l.isReprint,
      userName: l.userName || "",
      createdAt: l.createdAt,
    })),
  };
}
