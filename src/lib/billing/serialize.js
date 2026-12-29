// Invoice/Payment ডকুমেন্ট → JSON-নিরাপদ অবজেক্ট (Pure; ObjectId কে String() করে)। অভ্যন্তরীণ লক ফিল্ড ও clinicId বাদ।
const s = (v) => (v === undefined || v === null ? v ?? null : String(v));

export function serializeInvoice(doc) {
  if (!doc) return null;
  const o = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const {
    _id, __v, clinicId, opLockToken, opLockUntil, idempotencyKey, ...rest
  } = o;
  return {
    ...rest,
    id: String(_id),
    patientId: s(o.patientId),
    appointmentId: s(o.appointmentId),
    items: (o.items || []).map((it) => ({
      type: it.type,
      refId: it.refId ? String(it.refId) : "",
      code: it.code || "",
      name: it.name,
      ...(it.doctorName ? { doctorName: it.doctorName } : {}),
      qty: it.qty,
      unitPrice: it.unitPrice,
      amount: it.amount,
      tests: (it.tests || []).map((t) => ({ testId: s(t.testId), code: t.code, name: t.name })),
    })),
    discount: {
      percent: o.discount?.percent ?? 0,
      amount: o.discount?.amount ?? 0,
      doctorId: s(o.discount?.doctorId),
      doctorName: o.discount?.doctorName || "",
      reason: o.discount?.reason || "",
      approvedBy: s(o.discount?.approvedBy),
      approvedByName: o.discount?.approvedByName || "",
    },
    tax: { percent: o.tax?.percent ?? 0, amount: o.tax?.amount ?? 0 },
    referrer: o.referrer && o.referrer.referrerId
      ? { referrerId: String(o.referrer.referrerId), name: o.referrer.name || "", type: o.referrer.type || "" }
      : null,
  };
}

export function serializePayment(doc) {
  if (!doc) return null;
  const o = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const { _id, __v, clinicId, idempotencyKey, ...rest } = o;
  return { ...rest, id: String(_id), invoiceId: String(o.invoiceId) };
}
