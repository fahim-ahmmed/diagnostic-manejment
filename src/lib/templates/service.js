import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import DocTemplate from "../models/DocTemplate.js";
import { writeAudit } from "../audit.js";
import { getTemplateDefault, isTemplateType } from "./registry.js";

/**
 * সক্রিয় টেমপ্লেট। না থাকলে নিবন্ধিত ডিফল্ট (version 0, isDefault true)।
 * কনফিগে ডিফল্টের চাবিগুলো মিশিয়ে দেওয়া হয়, যাতে পরে নতুন ফিল্ড যোগ হলেও পুরনো টেমপ্লেট ভাঙে না।
 */
export async function getActiveTemplate(clinicId, type) {
  if (!isTemplateType(type)) throw new Error(`অজানা টেমপ্লেট টাইপ: ${type}`);
  await connectDB();
  const doc = await scoped(DocTemplate, clinicId).findOne({ type, active: true }).sort({ version: -1 }).lean();
  const base = getTemplateDefault(type);
  if (!doc) return { type, version: 0, isDefault: true, config: base };
  return { type, version: doc.version, isDefault: false, config: { ...base, ...(doc.config || {}) } };
}

export async function listTemplateVersions(clinicId, type, limit = 20) {
  await connectDB();
  const docs = await scoped(DocTemplate, clinicId).find({ type }).sort({ version: -1 }).limit(limit).lean();
  return docs.map((d) => ({ version: d.version, active: d.active, createdAt: d.createdAt, createdBy: d.createdBy }));
}

/** নতুন ভার্সন সেভ করে সক্রিয় করে; আগেরগুলো নিষ্ক্রিয় (ইতিহাস থাকে) */
export async function saveTemplateVersion(ctx, type, config) {
  if (!isTemplateType(type)) throw new Error(`অজানা টেমপ্লেট টাইপ: ${type}`);
  await connectDB();
  const t = scoped(DocTemplate, ctx.clinicId);
  const last = await t.findOne({ type }).sort({ version: -1 }).lean();
  const version = (last?.version ?? 0) + 1;
  await t.updateMany({ type, active: true }, { $set: { active: false } });
  const doc = await t.create({ type, version, active: true, config, createdBy: ctx.user?.id });
  await writeAudit(ctx, { action: "template.save", entity: `template:${type}`, entityId: doc._id, after: { version } });
  return { type, version, isDefault: false, config };
}
