// ইনভয়েস নম্বর (Pure): PREFIX-YYYY-000123, বছর ঢাকার সময়ে
import { todayDhaka } from "../opd/dates.js";

export function dhakaYear(now = new Date()) {
  return todayDhaka(now).slice(0, 4);
}

export function invoiceCounterKey(year) {
  return `invoice:${year}`;
}

export function cleanPrefix(prefix) {
  const p = String(prefix ?? "").trim();
  return p || "INV";
}

export function formatInvoiceNo(prefix, year, seq) {
  return `${cleanPrefix(prefix)}-${year}-${String(seq).padStart(6, "0")}`;
}
