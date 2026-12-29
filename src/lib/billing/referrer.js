// রেফারার খোঁজা (সার্ভার)। ফেজ ৫ মার্জের পর scoped(Referrer, clinicId) দিয়ে পড়া হয়।
import mongoose from "mongoose";
import { scoped } from "../db/scoped.js";
import Referrer from "../models/Referrer.js";
import { badRequest } from "../errors.js";

export async function findReferrer(clinicId, referrerId) {
  if (!mongoose.isValidObjectId(referrerId)) throw badRequest("invalid_referrer", "রেফারার ঠিক নয়");
  const doc = await scoped(Referrer, clinicId).findById(referrerId).lean();
  if (!doc) throw badRequest("referrer_not_found", "রেফারার পাওয়া যায়নি");
  if (doc.active === false) throw badRequest("referrer_inactive", "এই রেফারার নিষ্ক্রিয়");
  return { referrerId: doc._id, name: doc.name || "", type: doc.type || "" };
}
