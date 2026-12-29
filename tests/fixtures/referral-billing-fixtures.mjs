// চুক্তি 5.2 অনুযায়ী Invoice/Payment ফিক্সচার। src/lib/billing থেকে কিছু ইমপোর্ট করা হয় না (ফেজ ৪ সমান্তরালে তৈরি হচ্ছে)।
import { percentOf } from "../../src/lib/money.js";

export const CLINIC_A = "64b000000000000000000001";
export const CLINIC_B = "64b000000000000000000002";

let seq = 0;
export const oid = (n) => (0xa00000000000000000000000n + BigInt(n)).toString(16).padStart(24, "0");
export const nextId = () => oid(++seq);

/** চুক্তির calcInvoice এর সমতুল্য (শুধু ফিক্সচারের জন্য) */
export function calc({ items, discountPercent = 0, taxPercent = 0 }) {
  const subtotal = items.reduce((a, i) => a + i.amount, 0);
  const discountAmount = percentOf(subtotal, discountPercent);
  const taxable = subtotal - discountAmount;
  const taxAmount = percentOf(taxable, taxPercent);
  return { subtotal, discountAmount, taxAmount, total: taxable + taxAmount };
}

export function item({ type = "test", refId, name = "টেস্ট", unitPrice, qty = 1, category } = {}) {
  const it = { type, refId: refId ?? nextId(), code: "T", name, qty, unitPrice, amount: unitPrice * qty, tests: [] };
  if (category) it.category = category;
  return it;
}

export function makeInvoice({
  id = nextId(),
  invoiceNo = "FDC-2026-000001",
  items,
  discountPercent = 0,
  discountDoctorId = "",
  discountDoctorName = "",
  taxPercent = 0,
  referrer = null,
  paid = 0,
  status = "active",
  createdAt = new Date("2026-12-05T06:00:00Z"),
} = {}) {
  const c = calc({ items, discountPercent, taxPercent });
  return {
    _id: id,
    invoiceNo,
    invoiceSeq: 1,
    patientId: nextId(),
    patient: { patientNo: "P-1", name: "রোগী", age: 30, ageUnit: "year", gender: "male", phone: "01700000000" },
    appointmentId: null,
    items,
    subtotal: c.subtotal,
    discount: {
      percent: discountPercent,
      amount: c.discountAmount,
      doctorId: discountPercent > 0 ? discountDoctorId : "",
      doctorName: discountDoctorName,
      reason: "",
      approvedBy: "",
      approvedByName: "",
    },
    tax: { percent: taxPercent, amount: c.taxAmount },
    total: c.total,
    paid,
    due: Math.max(0, c.total - paid),
    referrer,
    status,
    locked: true,
    createdAt,
  };
}

export function makePayment({ id = nextId(), invoiceId, type = "payment", amount, method = "cash", date = "2026-12-05", receivedBy = "u1", receivedByName = "ক্যাশিয়ার", counterId } = {}) {
  const p = { _id: id, invoiceId, type, amount, method, txnRef: "", note: "", receivedBy, receivedByName, date };
  if (counterId) p.counterId = counterId;
  return p;
}

export const REFERRER_AGENT = (id = nextId()) => ({ _id: id, name: "এজেন্ট করিম", phone: "017", type: "agent", active: true, commissionRule: { defaultPercent: 10, byCategory: [], byTest: [], flat: [] } });
