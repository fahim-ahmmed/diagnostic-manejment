// ক্লিনিক ডেটা এক্সপোর্ট (server-only): ZIP স্ট্রিম, সব কোয়েরি scoped(), অডিট সহ।
import mongoose from "mongoose";
import Patient from "../models/Patient.js";
import Doctor from "../models/Doctor.js";
import Test from "../models/Test.js";
import { scoped } from "../db/scoped.js";
import { writeAudit } from "../audit.js";
import { zipStream } from "./zip.js";
import { EXPORT_DATASETS, EXPORT_README, csvHeader, csvRow } from "./export-spec.js";

const REAL_MODELS = { Patient, Doctor, Test };

/**
 * যেসব মডেল অন্য ফেজে তৈরি (Invoice, Payment, Commission) সেগুলোর কালেকশন সরাসরি নামে পড়া হয় (strict:false, শুধু পড়া)।
 * তবু scoped() এর মধ্য দিয়ে, তাই clinicId ফিল্টার বাধ্যতামূলক। কালেকশন না থাকলে ফাঁকা CSV (শুধু হেডার)।
 */
function genericReadModel(collection) {
  const name = `ExportRead_${collection}`;
  return (
    mongoose.models[name] ||
    mongoose.model(
      name,
      new mongoose.Schema({ clinicId: { type: mongoose.Schema.Types.ObjectId } }, { strict: false, collection })
    )
  );
}

function modelFor(ds) {
  return ds.model ? REAL_MODELS[ds.model] : genericReadModel(ds.collection);
}

async function* datasetChunks(ds, clinicId, counts) {
  yield csvHeader(ds);
  let q = scoped(modelFor(ds), clinicId).find({});
  if (ds.select) q = q.select(ds.select);
  const cursor = q.sort(ds.sort).lean().cursor();
  let n = 0;
  try {
    for await (const doc of cursor) {
      n += 1;
      yield csvRow(ds, doc);
    }
  } finally {
    counts[ds.key] = n;
    await cursor.close?.();
  }
}

/**
 * ফেরত: { filename-less stream } — AsyncGenerator<Buffer>।
 * ctx = { clinicId, user, role } (writeAudit এর ctx)। clinic = { id, name, slug }।
 */
export function streamClinicExport(ctx, clinic, { by = "clinic", now = new Date() } = {}) {
  const counts = {};
  async function* entries() {
    for (const ds of EXPORT_DATASETS) {
      yield { name: ds.file, chunks: datasetChunks(ds, ctx.clinicId, counts) };
    }
    yield { name: "README.txt", chunks: [EXPORT_README] };
    yield {
      name: "manifest.json",
      chunks: [JSON.stringify({ clinic: { id: clinic.id, name: clinic.name, slug: clinic.slug }, exportedAt: now.toISOString(), exportedBy: by, rows: counts }, null, 2)],
    };
  }

  async function* run() {
    await writeAudit(ctx, {
      action: "clinic.export.start", entity: "clinic", entityId: ctx.clinicId,
      note: `ডেটা এক্সপোর্ট শুরু (${by}); datasets: ${EXPORT_DATASETS.map((d) => d.key).join(",")}`,
    });
    yield* zipStream(entries(), { now });
    await writeAudit(ctx, {
      action: "clinic.export.done", entity: "clinic", entityId: ctx.clinicId, after: { rows: counts }, note: `ডেটা এক্সপোর্ট শেষ (${by})`,
    });
  }
  return run();
}
