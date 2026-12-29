// ইনভয়েস তালিকার ফিল্টার (Pure): কাউন্টারে যেভাবে খোঁজা হয় — তারিখ, ইনভয়েস নম্বর, রোগীর নাম/ফোন/নম্বর, অবস্থা, বাকি
import { fromBnDigits } from "../money.js";
import { isValidDateString } from "../catalog/schedule.js";
import { escapeRegex } from "../catalog/search.js";
import { INVOICE_STATUSES } from "./constants.js";

export const LIST_PAGE_SIZE = 50;

/** raw = { from, to, invoiceNo, q, status, dueOnly, page } (সব স্ট্রিং/ঐচ্ছিক) → { filter, page, error? } */
export function buildInvoiceFilter(raw = {}) {
  const filter = {};
  const from = (raw.from || "").trim();
  const to = (raw.to || "").trim();
  if (from && !isValidDateString(from)) return { error: "শুরুর তারিখ ঠিক নয়" };
  if (to && !isValidDateString(to)) return { error: "শেষ তারিখ ঠিক নয়" };
  if (from && to && from > to) return { error: "শুরুর তারিখ শেষ তারিখের পরে হতে পারে না" };
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = from;
    if (to) filter.date.$lte = to;
  }

  const no = fromBnDigits((raw.invoiceNo || "").trim());
  if (no) filter.invoiceNo = new RegExp(escapeRegex(no), "i");

  const q = fromBnDigits((raw.q || "").trim());
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ "patient.name": re }, { "patient.phone": re }, { "patient.patientNo": re }];
  }

  if (raw.status && INVOICE_STATUSES.includes(raw.status)) filter.status = raw.status;

  const dueOnly = raw.dueOnly === "1" || raw.dueOnly === true || raw.dueOnly === "true";
  if (dueOnly) {
    filter.due = { $gt: 0 };
    if (!filter.status) filter.status = "active"; // বাতিল ইনভয়েসের বাকি ধরা হয় না
  }

  const page = Math.max(1, Math.trunc(Number(raw.page)) || 1);
  return { filter, page };
}
