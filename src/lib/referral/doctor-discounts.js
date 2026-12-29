// ডাক্তার-ভিত্তিক ডিসকাউন্ট হিসাব (Pure): ইনভয়েসের ডিসকাউন্ট ডাক্তারের নামে ভাগ করে মোট মেলায়।
import { percentOf } from "../money.js";
import { discountShareAmount } from "./commission.js";
import { normalizeInvoice } from "./lifecycle.js";

const int = (v) => Math.trunc(Number(v) || 0);
export const UNATTRIBUTED_KEY = "__none__";

/**
 * শুধু active ইনভয়েস। বাতিল ইনভয়েসের ডিসকাউন্ট ধরা হয় না।
 * rows এর যোগফল (unattributed সহ) == totalDiscount (ইনভয়েসের ডিসকাউন্টের যোগফল), না মিললে reconciled=false।
 */
export function groupDiscountsByDoctor(rawInvoices = [], settings = {}) {
  const map = new Map();
  let totalDiscount = 0;
  let totalSubtotal = 0;
  let invoiceCount = 0;
  let formulaDrift = 0;

  for (const raw of rawInvoices) {
    const inv = normalizeInvoice(raw);
    if (!inv || inv.status !== "active") continue;
    const amount = inv.discount.amount ?? percentOf(inv.subtotal, inv.discount.percent);
    if (amount <= 0) continue;
    invoiceCount += 1;
    totalDiscount += amount;
    totalSubtotal += inv.subtotal;
    if (inv.discount.amount !== undefined && inv.discount.amount !== percentOf(inv.subtotal, inv.discount.percent)) formulaDrift += 1;

    const key = inv.discount.doctorId || UNATTRIBUTED_KEY;
    const row = map.get(key) ?? {
      doctorId: key === UNATTRIBUTED_KEY ? "" : key,
      doctorName: key === UNATTRIBUTED_KEY ? "ডাক্তার ছাড়া (অনির্ধারিত)" : inv.discount.doctorName,
      invoices: 0,
      subtotal: 0,
      discountTotal: 0,
      doctorBorne: 0,
      unattributed: key === UNATTRIBUTED_KEY,
    };
    row.invoices += 1;
    row.subtotal += inv.subtotal;
    row.discountTotal += amount;
    if (key !== UNATTRIBUTED_KEY) row.doctorBorne += discountShareAmount(amount, settings);
    if (!row.doctorName && inv.discount.doctorName) row.doctorName = inv.discount.doctorName;
    map.set(key, row);
  }

  const rows = [...map.values()].sort((a, b) => b.discountTotal - a.discountTotal);
  const rowsTotal = rows.reduce((a, r) => a + r.discountTotal, 0);
  const unattributedTotal = rows.filter((r) => r.unattributed).reduce((a, r) => a + r.discountTotal, 0);
  return {
    rows,
    invoiceCount,
    totalDiscount,
    rowsTotal,
    unattributedTotal,
    formulaDrift,
    reconciled: rowsTotal === totalDiscount && unattributedTotal === 0 && formulaDrift === 0,
    sumsEqual: rowsTotal === totalDiscount,
  };
}
