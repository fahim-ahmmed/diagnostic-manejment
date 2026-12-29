// Tenant-scoped ডাটা অ্যাক্সেস। ক্লিনিকের ডেটার জন্য সরাসরি Model.find({}) নিষিদ্ধ, সবসময় এই হেল্পার।
// Pure: mongoose import নেই (Model যা পাস করা হয় তাই ব্যবহার করে), তাই unit test করা যায়।

const UPDATE_OPERATORS = ["$set", "$setOnInsert", "$unset", "$inc", "$min", "$max", "$rename", "$mul"];

function stripClinicId(update) {
  if (Array.isArray(update)) {
    throw new Error("scoped(): aggregation-pipeline update অনুমোদিত নয় (clinicId বদলে যেতে পারে)");
  }
  if (!update || typeof update !== "object") return update;
  const out = { ...update };
  delete out.clinicId;
  for (const op of UPDATE_OPERATORS) {
    if (out[op] && typeof out[op] === "object") {
      out[op] = { ...out[op] };
      delete out[op].clinicId;
    }
  }
  return out;
}

function castClinicId(Model, clinicId) {
  const path = Model?.schema?.path?.("clinicId");
  if (path && typeof path.cast === "function") {
    try {
      return path.cast(clinicId);
    } catch {
      return clinicId;
    }
  }
  return clinicId;
}

export function scoped(Model, clinicId) {
  if (!clinicId) throw new Error("scoped(): clinicId আবশ্যক");
  const cid = clinicId;
  // filter এ কেউ clinicId দিলেও tenant এর মানই জিতবে
  const withTenant = (filter = {}) => ({ ...filter, clinicId: cid });

  return {
    clinicId: cid,

    find: (filter, ...rest) => Model.find(withTenant(filter), ...rest),
    findOne: (filter, ...rest) => Model.findOne(withTenant(filter), ...rest),
    findById: (id, ...rest) => Model.findOne(withTenant({ _id: id }), ...rest),
    countDocuments: (filter) => Model.countDocuments(withTenant(filter)),
    distinct: (field, filter) => Model.distinct(field, withTenant(filter)),

    create: (doc) =>
      Array.isArray(doc)
        ? Model.create(doc.map((d) => ({ ...d, clinicId: cid })))
        : Model.create({ ...doc, clinicId: cid }),

    updateOne: (filter, update, ...rest) =>
      Model.updateOne(withTenant(filter), stripClinicId(update), ...rest),
    updateMany: (filter, update, ...rest) =>
      Model.updateMany(withTenant(filter), stripClinicId(update), ...rest),
    findOneAndUpdate: (filter, update, ...rest) =>
      Model.findOneAndUpdate(withTenant(filter), stripClinicId(update), ...rest),

    deleteOne: (filter) => Model.deleteOne(withTenant(filter)),
    deleteMany: (filter) => Model.deleteMany(withTenant(filter)),

    // pipeline এর শুরুতে clinicId $match বসে। $lookup ইত্যাদিতে অন্য কালেকশনের scope ডেভেলপারের দায়িত্ব।
    aggregate: (pipeline = []) =>
      Model.aggregate([{ $match: { clinicId: castClinicId(Model, cid) } }, ...pipeline]),
  };
}
