// সব মডেলের ইনডেক্স ডাটাবেসে তৈরি/সিঙ্ক করে। প্রতিটা ডিপ্লয়/রিস্টোরের পর চালান।
//   docker compose --profile tools run --rm tools node deploy/scripts/sync-indexes.mjs
// --prune দিলে স্কিমায় না থাকা পুরনো ইনডেক্স মুছে ফেলে (syncIndexes); ছাড়া শুধু নতুনগুলো যোগ করে (নিরাপদ)।
import "./_env.mjs";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import mongoose from "mongoose";

const prune = process.argv.includes("--prune");
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src/lib/models");

await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "diagnostic_saas" });
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js"))) {
  await import(pathToFileURL(path.join(dir, f)).href);
}

let failed = 0;
for (const [name, Model] of Object.entries(mongoose.models)) {
  try {
    if (prune) await Model.syncIndexes();
    else await Model.createIndexes();
    console.log(`ok   ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}: ${err.message}`);
  }
}
await mongoose.disconnect();
process.exit(failed ? 1 : 0);
