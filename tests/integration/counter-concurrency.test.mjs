// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration`
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Counter from "../../src/lib/models/Counter.js";
import { nextSequence, allocateWithLimit, readSequences } from "../../src/lib/db/counter.js";

const uri = process.env.MONGODB_URI_TEST;
const opts = { skip: !uri && "MONGODB_URI_TEST সেট করা নেই" };

async function withDb(fn) {
  await mongoose.connect(uri, { dbName: `counter_test_${Date.now()}` });
  try {
    await Counter.init(); // unique ইনডেক্স তৈরি নিশ্চিত
    await fn();
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

test("nextSequence: সমান্তরালে ডুপ্লিকেট নম্বর হয় না", opts, async () => {
  await withDb(async () => {
    const clinic = String(new mongoose.Types.ObjectId());
    const nums = await Promise.all(Array.from({ length: 40 }, () => nextSequence(clinic, "patient")));
    assert.equal(new Set(nums).size, 40);
    assert.equal(Math.min(...nums), 1);
    assert.equal(Math.max(...nums), 40);
  });
});

test("allocateWithLimit: সীমার বেশি সিরিয়াল কখনো দেয় না", opts, async () => {
  await withDb(async () => {
    const clinic = String(new mongoose.Types.ObjectId());
    const key = "serial:d1:2026-12-10:10:00";
    const results = await Promise.all(Array.from({ length: 30 }, () => allocateWithLimit(clinic, key, 10)));
    const got = results.filter((r) => r !== null).sort((a, b) => a - b);
    assert.deepEqual(got, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(results.filter((r) => r === null).length, 20);
    assert.equal((await readSequences(clinic, [key])).get(key), 10);
  });
});

test("কাউন্টার ক্লিনিক অনুযায়ী আলাদা", opts, async () => {
  await withDb(async () => {
    const a = String(new mongoose.Types.ObjectId());
    const b = String(new mongoose.Types.ObjectId());
    assert.equal(await nextSequence(a, "patient"), 1);
    assert.equal(await nextSequence(a, "patient"), 2);
    assert.equal(await nextSequence(b, "patient"), 1);
    assert.equal((await readSequences(a, ["patient"])).get("patient"), 2);
    assert.equal((await readSequences(b, ["patient"])).get("patient"), 1);
  });
});
