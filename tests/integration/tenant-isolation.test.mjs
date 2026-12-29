// চালাতে: MONGODB_URI_TEST সেট করে `npm run test:integration`
// (আলাদা টেস্ট ডাটাবেস দিন, শেষে ডাটাবেস মুছে ফেলা হয়)
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { scoped } from "../../src/lib/db/scoped.js";

const uri = process.env.MONGODB_URI_TEST;

test("tenant isolation (real MongoDB)", { skip: !uri && "MONGODB_URI_TEST সেট করা নেই" }, async () => {
  await mongoose.connect(uri, { dbName: `iso_test_${Date.now()}` });
  try {
    const Item = mongoose.model(
      "IsolationItem",
      new mongoose.Schema({
        clinicId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
        name: String,
        n: Number,
      })
    );

    const A = new mongoose.Types.ObjectId();
    const B = new mongoose.Types.ObjectId();
    const a = scoped(Item, String(A));
    const b = scoped(Item, String(B));

    const aDoc = await a.create({ name: "a-1", n: 1 });
    const bDoc = await b.create({ name: "b-1", n: 10 });
    await b.create({ name: "b-2", n: 20 });

    // পড়া
    assert.equal((await a.find()).length, 1);
    assert.equal((await b.find()).length, 2);
    assert.equal(await a.findById(bDoc._id), null, "A, B এর ডকুমেন্ট ID দিয়েও পায় না");

    // spoofed clinicId
    assert.equal((await a.find({ clinicId: B })).length, 1, "filter এ B দিলেও A এরটাই আসে");

    // লেখা
    const r1 = await a.updateOne({ _id: bDoc._id }, { $set: { name: "hacked" } });
    assert.equal(r1.modifiedCount, 0);
    assert.equal((await Item.findById(bDoc._id)).name, "b-1");

    // clinicId বদলানো যায় না
    await a.updateOne({ _id: aDoc._id }, { $set: { clinicId: B, name: "a-2" } });
    const after = await Item.findById(aDoc._id);
    assert.equal(String(after.clinicId), String(A));
    assert.equal(after.name, "a-2");

    // মোছা
    const r2 = await a.deleteOne({ _id: bDoc._id });
    assert.equal(r2.deletedCount, 0);
    assert.ok(await Item.findById(bDoc._id));

    // aggregate
    const agg = await a.aggregate([{ $group: { _id: null, total: { $sum: "$n" } } }]);
    assert.equal(agg[0].total, 1);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
