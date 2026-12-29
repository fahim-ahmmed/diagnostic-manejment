// বিলিং (ফেজ ৪) এর Invoice/Payment পড়ার একমাত্র জায়গা। ইন্টিগ্রেটর চাইলে শুধু এই ফাইল বদলাবে।
//
// ফেজ ৪ এর মডেল (src/lib/models/Invoice.js, Payment.js) এই ফেজে নেই, আর src/lib/billing থেকে ইমপোর্ট নিষিদ্ধ।
// তাই এখানে চুক্তি 5.2 অনুযায়ী কালেকশন ("invoices", "payments") পড়ার জন্য READ-ONLY "ভিউ মডেল" আছে।
//  - মডেলের নাম ইচ্ছে করে আলাদা (AccountsInvoiceView/AccountsPaymentView): ফেজ ৪ পরে
//    `mongoose.models.Invoice || mongoose.model("Invoice", ...)` দিয়ে নিজের স্কিমা ও ইনডেক্স নিয়ে নিবন্ধিত হবে;
//    আমরা "Invoice" নামে নিবন্ধন করলে তাদের স্কিমা চাপা পড়ত।
//  - autoIndex/autoCreate বন্ধ: এই ভিউ কোনো ইনডেক্স/কালেকশন বানায় না। কোনো লেখার ফাংশনও নেই।
//  - সব কোয়েরি scoped() দিয়ে (clinicId সবসময়)।
//
// ওয়্যারিং (ফেজ ৪ মার্জের পর, ঐচ্ছিক): নিচের দুই ভিউ মডেলের জায়গায় লিখুন
//   import Invoice from "../models/Invoice.js"; import Payment from "../models/Payment.js";
//   const InvoiceModel = Invoice; const PaymentModel = Payment;
import mongoose from "mongoose";
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import { dhakaDayBounds, dhakaRangeBounds } from "./dates.js";

const InvoiceModel = Invoice;
const PaymentModel = Payment;

const MAX_ROWS = 20000;
const validIds = (ids) => [...new Set((ids ?? []).map(String))].filter((x) => mongoose.isValidObjectId(x));

export async function getInvoiceById(clinicId, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  return scoped(InvoiceModel, clinicId).findById(id).lean();
}

export async function getInvoicesByIds(clinicId, ids) {
  const list = validIds(ids);
  if (!list.length) return [];
  await connectDB();
  return scoped(InvoiceModel, clinicId).find({ _id: { $in: list } }).limit(MAX_ROWS).lean();
}

/** ঢাকার তারিখ-পরিসরে (দুই প্রান্ত অন্তর্ভুক্ত) তৈরি ইনভয়েস */
export async function getInvoicesCreatedBetween(clinicId, from, to) {
  await connectDB();
  const { start, end } = dhakaRangeBounds(from, to);
  return scoped(InvoiceModel, clinicId).find({ createdAt: { $gte: start, $lt: end } }).sort({ createdAt: 1 }).limit(MAX_ROWS).lean();
}

export async function getInvoicesCreatedOn(clinicId, date) {
  await connectDB();
  const { start, end } = dhakaDayBounds(date);
  return scoped(InvoiceModel, clinicId).find({ createdAt: { $gte: start, $lt: end } }).sort({ createdAt: 1 }).limit(MAX_ROWS).lean();
}

/** বকেয়া আছে এমন সক্রিয় ইনভয়েস */
export async function getInvoicesWithDue(clinicId, limit = 2000) {
  await connectDB();
  return scoped(InvoiceModel, clinicId)
    .find({ status: { $ne: "cancelled" }, due: { $gt: 0 } })
    .sort({ due: -1 })
    .limit(limit)
    .lean();
}

/** একটা দিনের সব পেমেন্ট/রিফান্ড সারি (payment.date = ঢাকা-তারিখ) */
export async function getPaymentsOn(clinicId, date) {
  await connectDB();
  return scoped(PaymentModel, clinicId).find({ date }).limit(MAX_ROWS).lean();
}

/** ইনভয়েসগুলোর সব পেমেন্ট/রিফান্ড (ইনভয়েস-ব্যালেন্স যাচাইয়ের জন্য, তারিখ নির্বিশেষে) */
export async function getPaymentsForInvoices(clinicId, invoiceIds) {
  const list = validIds(invoiceIds);
  if (!list.length) return [];
  await connectDB();
  return scoped(PaymentModel, clinicId)
    .find({ invoiceId: { $in: list.map((x) => new mongoose.Types.ObjectId(x)) } })
    .limit(MAX_ROWS * 2)
    .lean();
}

/** রিপোর্টের জন্য: পরিসরের পেমেন্ট ডেটাবেসেই গ্রুপ করে ({date, method, type, amount, count}) */
export async function getPaymentTotals(clinicId, from, to) {
  await connectDB();
  const rows = await scoped(PaymentModel, clinicId).aggregate([
    { $match: { date: { $gte: from, $lte: to }, type: { $in: ["payment", "refund"] } } },
    { $group: { _id: { date: "$date", method: "$method", type: "$type" }, amount: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);
  return rows.map((r) => ({ date: r._id.date, method: r._id.method, type: r._id.type, amount: r.amount, count: r.count }));
}

/** ডাক্তার-ভিত্তিক ডিসকাউন্টের জন্য: পরিসরের ডিসকাউন্টযুক্ত ইনভয়েস (শুধু দরকারি ফিল্ড) */
export async function getDiscountedInvoicesBetween(clinicId, from, to) {
  await connectDB();
  const { start, end } = dhakaRangeBounds(from, to);
  return scoped(InvoiceModel, clinicId)
    .find({ createdAt: { $gte: start, $lt: end }, "discount.percent": { $gt: 0 } })
    .select("invoiceNo status createdAt subtotal discount total")
    .limit(MAX_ROWS)
    .lean();
}
