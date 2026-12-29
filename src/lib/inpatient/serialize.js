// JSON-নিরাপদ সিরিয়ালাইজার (Pure: ObjectId -> string, clinicId বাদ)
const s = (v) => (v === undefined || v === null ? null : String(v));

function raw(doc) {
  if (!doc) return null;
  return typeof doc.toObject === "function" ? doc.toObject() : doc;
}

export function serializeWard(doc) {
  const o = raw(doc);
  if (!o) return null;
  const { _id, __v, clinicId, ...rest } = o;
  return { ...rest, id: String(_id) };
}

export function serializeBed(doc) {
  const o = raw(doc);
  if (!o) return null;
  const { _id, __v, clinicId, ...rest } = o;
  return {
    ...rest,
    id: String(_id),
    wardId: s(o.wardId),
    currentAdmissionId: s(o.currentAdmissionId),
  };
}

export function serializeAdmission(doc) {
  const o = raw(doc);
  if (!o) return null;
  const { _id, __v, clinicId, ...rest } = o;
  return {
    ...rest,
    id: String(_id),
    patientId: s(o.patientId),
    bedId: s(o.bedId),
    wardId: s(o.wardId),
    doctorId: s(o.doctorId),
    finalInvoiceId: s(o.finalInvoiceId),
    discount: {
      percent: o.discount?.percent ?? 0,
      amount: o.discount?.amount ?? 0,
      doctorId: s(o.discount?.doctorId),
      doctorName: o.discount?.doctorName || "",
      reason: o.discount?.reason || "",
    },
    advances: (o.advances || []).map((a) => ({ ...a, id: s(a._id) })),
    charges: (o.charges || []).map((c) => ({ ...c, id: s(c._id) })),
    transfers: (o.transfers || []).map((t) => ({
      ...t,
      id: s(t._id),
      fromBedId: s(t.fromBedId),
      fromWardId: s(t.fromWardId),
      toBedId: s(t.toBedId),
      toWardId: s(t.toWardId),
    })),
  };
}

export function serializeDelivery(doc) {
  const o = raw(doc);
  if (!o) return null;
  const { _id, __v, clinicId, ...rest } = o;
  return {
    ...rest,
    id: String(_id),
    admissionId: s(o.admissionId),
    patientId: s(o.patientId),
    doctorId: s(o.doctorId),
    babies: (o.babies || []).map((b) => ({ ...b, id: s(b._id) })),
  };
}

export function serializeOtBooking(doc) {
  const o = raw(doc);
  if (!o) return null;
  const { _id, __v, clinicId, ...rest } = o;
  return {
    ...rest,
    id: String(_id),
    admissionId: s(o.admissionId),
    patientId: s(o.patientId),
    surgeonId: s(o.surgeonId),
  };
}
