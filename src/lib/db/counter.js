import Counter from "../models/Counter.js";
import { scoped } from "./scoped.js";
import { isDuplicateKey } from "./errors.js";

/** পরের ক্রমিক সংখ্যা (পরমাণবিক $inc)। প্রথমবার একসাথে দুই রিকোয়েস্ট এলে retry করে। */
export async function nextSequence(clinicId, key) {
  const c = scoped(Counter, clinicId);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const doc = await c.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { new: true, upsert: true }).lean();
      return doc.seq;
    } catch (err) {
      if (!isDuplicateKey(err) || attempt === 2) throw err;
    }
  }
}

/**
 * সীমাসহ ক্রমিক সংখ্যা: seq < max হলেই বাড়ায়। সীমা পূর্ণ হলে null।
 * (শর্ত না মিললে upsert ডুপ্লিকেট কী এরর দেয়, সেটাই "পূর্ণ" সংকেত)
 */
export async function allocateWithLimit(clinicId, key, max) {
  const c = scoped(Counter, clinicId);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const doc = await c
        .findOneAndUpdate({ key, seq: { $lt: max } }, { $inc: { seq: 1 } }, { new: true, upsert: true })
        .lean();
      return doc.seq;
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
      const current = await c.findOne({ key }).lean();
      if (current && current.seq >= max) return null; // সত্যিই পূর্ণ
      // নইলে প্রথমবারের রেস, আবার চেষ্টা
    }
  }
  return null;
}

/** বর্তমান মান (বুক হওয়া সংখ্যা) পড়ার জন্য: key => seq এর Map */
export async function readSequences(clinicId, keys) {
  if (!keys.length) return new Map();
  const docs = await scoped(Counter, clinicId).find({ key: { $in: keys } }).lean();
  return new Map(docs.map((d) => [d.key, d.seq]));
}
