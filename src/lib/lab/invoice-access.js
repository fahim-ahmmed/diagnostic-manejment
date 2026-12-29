// বিলিং মডিউল (ফেজ ৪) এর Invoice সংগ্রহ শুধু পড়ার জন্য (scoped(Invoice, clinicId) দিয়ে)।
import mongoose from "mongoose";
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import Invoice from "../models/Invoice.js";

export async function loadInvoice(clinicId, invoiceId) {
  if (!invoiceId || !mongoose.isValidObjectId(String(invoiceId))) return null;
  await connectDB();
  const inv = await scoped(Invoice, clinicId).findById(invoiceId).lean();
  if (!inv) return null;
  const { _id, clinicId: _c, ...rest } = inv;
  return { id: String(_id), ...rest, patientId: rest.patientId ? String(rest.patientId) : undefined };
}

/** { due, status, invoiceNo } অথবা null (ইনভয়েস/বিলিং নেই) */
export async function loadInvoiceDue(clinicId, invoiceId) {
  const inv = await loadInvoice(clinicId, invoiceId);
  return inv ? { due: inv.due ?? 0, status: inv.status, invoiceNo: inv.invoiceNo } : null;
}
