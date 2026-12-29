import { badRequest } from "../errors.js";
import { scoped } from "../db/scoped.js";
import { serializeDoc } from "../serialize.js";
import Test from "../models/Test.js";

export function serializePackage(doc) {
  const out = serializeDoc(doc);
  return { ...out, testIds: (doc.testIds || []).map(String) };
}

/** সব testId এই ক্লিনিকের কিনা যাচাই করে (ডুপ্লিকেট বাদ দিয়ে ফেরত দেয়) */
export async function assertTestsBelongToClinic(clinicId, ids) {
  const unique = [...new Set(ids)];
  const count = await scoped(Test, clinicId).countDocuments({ _id: { $in: unique } });
  if (count !== unique.length) throw badRequest("invalid_tests", "কিছু টেস্ট এই ক্লিনিকের তালিকায় নেই");
  return unique;
}
