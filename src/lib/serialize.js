// lean() ডকুমেন্ট → JSON-নিরাপদ অবজেক্ট (_id → id, __v ও clinicId বাদ)
export function serializeDoc(doc) {
  if (!doc) return null;
  const { _id, __v, clinicId, ...rest } = doc;
  return { id: String(_id), ...rest };
}
