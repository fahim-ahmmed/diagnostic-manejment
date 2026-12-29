// SMS ক্রেডিট (সার্ভার)। ব্যালেন্স = Clinic.limits.smsCredits, বদল হয় একটাই পরমাণবিক ডাটাবেস অপারেশনে,
// তাই সমান্তরাল পাঠানোতেও কখনো ঋণাত্মক হয় না।
import Clinic from "../models/Clinic.js";
import SmsCreditLedger from "../models/SmsCreditLedger.js";
import { scoped } from "../db/scoped.js";
import { badRequest, notFound } from "../errors.js";

export async function getBalance(clinicId) {
  const c = await Clinic.findById(clinicId).select("limits.smsCredits").lean();
  return c?.limits?.smsCredits ?? 0;
}

/** n ক্রেডিট কাটে। যথেষ্ট না থাকলে null (কিছুই কাটে না), নইলে নতুন ব্যালেন্স। */
export async function deductCredits(clinicId, n) {
  if (!Number.isInteger(n) || n <= 0) throw new Error("deductCredits: n ধনাত্মক পূর্ণসংখ্যা হতে হবে");
  const doc = await Clinic.findOneAndUpdate(
    { _id: clinicId, "limits.smsCredits": { $gte: n } },
    { $inc: { "limits.smsCredits": -n } },
    { new: true }
  )
    .select("limits.smsCredits")
    .lean();
  return doc ? doc.limits.smsCredits : null;
}

/** n ক্রেডিট যোগ (টপ-আপ বা ব্যর্থ SMS এর ফেরত)। নতুন ব্যালেন্স ফেরত। */
export async function addCredits(clinicId, n) {
  if (!Number.isInteger(n) || n <= 0) throw new Error("addCredits: n ধনাত্মক পূর্ণসংখ্যা হতে হবে");
  const doc = await Clinic.findOneAndUpdate({ _id: clinicId }, { $inc: { "limits.smsCredits": n } }, { new: true })
    .select("limits.smsCredits")
    .lean();
  if (!doc) throw notFound("clinic_not_found", "ক্লিনিক পাওয়া যায়নি");
  return doc.limits.smsCredits;
}

export function writeLedger(clinicId, entry) {
  return scoped(SmsCreditLedger, clinicId).create(entry);
}

/** সুপার-অ্যাডমিনের টপ-আপ: ব্যালেন্সে যোগ + লেজার এন্ট্রি */
export async function topUpCredits({ clinicId, amount, note, by }) {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000) {
    throw badRequest("invalid_amount", "ক্রেডিটের পরিমাণ ১ থেকে ১০,০০,০০০ এর মধ্যে পূর্ণসংখ্যা হতে হবে");
  }
  const balanceAfter = await addCredits(clinicId, amount);
  await writeLedger(clinicId, {
    delta: amount,
    balanceAfter,
    reason: "topup",
    note: note || "",
    byName: by?.name,
    createdBy: by?.id,
  });
  return { balanceAfter };
}
