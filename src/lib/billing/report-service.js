// রিপোর্ট (সার্ভার): ডাক্তার-ভিত্তিক ডিসকাউন্ট, মাধ্যম অনুযায়ী দৈনিক কালেকশন
import { badRequest } from "../errors.js";
import { scoped } from "../db/scoped.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import { checkReportRange, doctorDiscountRows, pivotDailyCollection } from "./reports.js";

function assertRange(from, to) {
  const r = checkReportRange(from, to);
  if (!r.ok) throw badRequest("invalid_range", r.message);
}

/** বাতিল ইনভয়েস বাদ। প্রতি ডাক্তারের: ইনভয়েস সংখ্যা, মোট ডিসকাউন্ট (পয়সা), গড় ডিসকাউন্ট % */
export async function doctorDiscountReport(clinicId, from, to) {
  assertRange(from, to);
  const groups = await scoped(Invoice, clinicId).aggregate([
    {
      $match: {
        date: { $gte: from, $lte: to },
        status: "active",
        "discount.amount": { $gt: 0 },
      },
    },
    {
      $group: {
        _id: "$discount.doctorId",
        doctorName: { $last: "$discount.doctorName" },
        invoices: { $sum: 1 },
        totalDiscount: { $sum: "$discount.amount" },
        totalSubtotal: { $sum: "$subtotal" },
        avgPercent: { $avg: "$discount.percent" },
      },
    },
  ]);
  const rows = doctorDiscountRows(groups);
  const totals = rows.reduce(
    (t, r) => ({ invoices: t.invoices + r.invoices, totalDiscount: t.totalDiscount + r.totalDiscount }),
    { invoices: 0, totalDiscount: 0 }
  );
  return { from, to, rows, totals };
}

/** পেমেন্ট ও রিফান্ড সব (বাতিল ইনভয়েসের আগের লেনদেনও, কারণ ক্যাশ আসল ঘটনা) — দিন × মাধ্যম */
export async function dailyCollectionReport(clinicId, from, to) {
  assertRange(from, to);
  const groups = await scoped(Payment, clinicId).aggregate([
    { $match: { date: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: { date: "$date", method: "$method" },
        received: { $sum: { $cond: [{ $eq: ["$type", "payment"] }, "$amount", 0] } },
        refunded: { $sum: { $cond: [{ $eq: ["$type", "refund"] }, "$amount", 0] } },
      },
    },
  ]);
  const pivot = pivotDailyCollection(groups.map((g) => ({ date: g._id.date, method: g._id.method, received: g.received, refunded: g.refunded })));
  return { from, to, ...pivot };
}
