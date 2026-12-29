import test from "node:test";
import assert from "node:assert/strict";
import { scoped } from "../../src/lib/db/scoped.js";

function fakeModel() {
  const calls = [];
  const rec = (name) => (...args) => { calls.push({ name, args }); return { name, args }; };
  return {
    calls,
    find: rec("find"), findOne: rec("findOne"), countDocuments: rec("countDocuments"), distinct: rec("distinct"),
    create: rec("create"), updateOne: rec("updateOne"), updateMany: rec("updateMany"),
    findOneAndUpdate: rec("findOneAndUpdate"), deleteOne: rec("deleteOne"), deleteMany: rec("deleteMany"),
    aggregate: rec("aggregate"),
  };
}

test("clinicId is required", () => {
  assert.throws(() => scoped(fakeModel(), ""), /clinicId/);
});

test("find/findOne/count add clinicId", () => {
  const M = fakeModel();
  const s = scoped(M, "A");
  assert.deepEqual(s.find({ name: "x" }).args[0], { name: "x", clinicId: "A" });
  assert.deepEqual(s.findOne().args[0], { clinicId: "A" });
  assert.deepEqual(s.countDocuments({}).args[0], { clinicId: "A" });
  assert.deepEqual(s.findById("id1").args[0], { _id: "id1", clinicId: "A" });
});

test("a spoofed clinicId in filter cannot escape the tenant", () => {
  const s = scoped(fakeModel(), "A");
  assert.equal(s.find({ clinicId: "B" }).args[0].clinicId, "A");
  assert.equal(s.deleteOne({ clinicId: "B", _id: 1 }).args[0].clinicId, "A");
});

test("create forces clinicId (single and array)", () => {
  const s = scoped(fakeModel(), "A");
  assert.equal(s.create({ name: "x", clinicId: "B" }).args[0].clinicId, "A");
  assert.deepEqual(s.create([{ n: 1 }, { n: 2, clinicId: "B" }]).args[0].map((d) => d.clinicId), ["A", "A"]);
});

test("updates cannot move a document to another clinic", () => {
  const s = scoped(fakeModel(), "A");
  const r = s.updateOne({ _id: 1 }, { $set: { clinicId: "B", name: "n" }, clinicId: "B" });
  assert.deepEqual(r.args[0], { _id: 1, clinicId: "A" });
  assert.deepEqual(r.args[1], { $set: { name: "n" } });
});

test("pipeline-style updates are rejected", () => {
  const s = scoped(fakeModel(), "A");
  assert.throws(() => s.updateOne({}, [{ $set: { clinicId: "B" } }]), /pipeline/);
});

test("aggregate starts with tenant $match", () => {
  const s = scoped(fakeModel(), "A");
  const r = s.aggregate([{ $group: { _id: null, n: { $sum: 1 } } }]);
  assert.deepEqual(r.args[0][0], { $match: { clinicId: "A" } });
  assert.equal(r.args[0].length, 2);
});

test("distinct ও tenant filter", () => {
  const s = scoped(fakeModel(), "A");
  const r = s.distinct("category", { clinicId: "B" });
  assert.equal(r.args[0], "category");
  assert.deepEqual(r.args[1], { clinicId: "A" });
});
