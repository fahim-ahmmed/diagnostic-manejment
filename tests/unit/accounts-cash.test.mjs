import test from "node:test";
import assert from "node:assert/strict";
import { cashExpectedByCounter, counterKeyOf, evaluateClosing, canCloseCounter, DEFAULT_COUNTER } from "../../src/lib/accounts/cash.js";
import { makePayment } from "../fixtures/referral-billing-fixtures.mjs";

test("counterKeyOf: counterId > receivedBy > main", () => {
  assert.equal(counterKeyOf({ counterId: "c1", receivedBy: "u1" }), "c1");
  assert.equal(counterKeyOf({ receivedBy: "u1" }), "u1");
  assert.equal(counterKeyOf({}), DEFAULT_COUNTER);
});

test("cashExpectedByCounter: শুধু নগদ; পেমেন্ট − রিফান্ড; কাউন্টার অনুযায়ী", () => {
  const rows = cashExpectedByCounter([
    makePayment({ invoiceId: "i1", amount: 50000, method: "cash", receivedBy: "u1", receivedByName: "রহিম" }),
    makePayment({ invoiceId: "i2", amount: 20000, method: "cash", receivedBy: "u1", receivedByName: "রহিম" }),
    makePayment({ invoiceId: "i1", type: "refund", amount: 5000, method: "cash", receivedBy: "u1", receivedByName: "রহিম" }),
    makePayment({ invoiceId: "i3", amount: 99999, method: "bkash", receivedBy: "u1" }), // নগদ নয়
    makePayment({ invoiceId: "i4", amount: 10000, method: "cash", receivedBy: "u2", receivedByName: "করিম" }),
    makePayment({ invoiceId: "i5", amount: 7000, method: "cash", receivedBy: "u3", counterId: "main-desk" }),
  ]);
  const byKey = Object.fromEntries(rows.map((r) => [r.counterId, r]));
  assert.equal(byKey.u1.cashIn, 70000);
  assert.equal(byKey.u1.cashRefund, 5000);
  assert.equal(byKey.u1.expected, 65000);
  assert.equal(byKey.u1.label, "রহিম");
  assert.equal(byKey.u2.expected, 10000);
  assert.equal(byKey["main-desk"].expected, 7000);
  assert.deepEqual(byKey["main-desk"].receivedByIds, ["u3"]);
  assert.equal(rows.length, 3);
});

test("cashExpectedByCounter: শুধু রিফান্ড হলে ঋণাত্মক প্রত্যাশা; অজানা type উপেক্ষা; খালি নিরাপদ", () => {
  const rows = cashExpectedByCounter([makePayment({ invoiceId: "i", type: "refund", amount: 300, receivedBy: "u1" }), { type: "weird", method: "cash", amount: 5 }]);
  assert.equal(rows[0].expected, -300);
  assert.deepEqual(cashExpectedByCounter([]), []);
});

test("evaluateClosing: মিললে ok; পার্থক্যে কারণ আবশ্যক; ঘাটতি ঋণাত্মক", () => {
  assert.deepEqual(evaluateClosing({ expected: 65000, counted: 65000 }), { ok: true, expected: 65000, counted: 65000, difference: 0 });
  const noNote = evaluateClosing({ expected: 65000, counted: 64000 });
  assert.equal(noNote.ok, false);
  assert.equal(noNote.code, "note_required");
  assert.equal(noNote.difference, -1000);
  assert.equal(evaluateClosing({ expected: 65000, counted: 64000, note: "ভুল খুচরা" }).difference, -1000);
  assert.equal(evaluateClosing({ expected: 100, counted: 150, note: "বেশি" }).difference, 50);
});

test("evaluateClosing: অবৈধ counted", () => {
  for (const bad of [-1, 1.5, "abc", null, undefined]) assert.equal(evaluateClosing({ expected: 0, counted: bad }).code, "invalid_counted", String(bad));
});

test("canCloseCounter: ম্যানেজার সব; শুধু cashClose ইউজার নিজের টাকা নেওয়া কাউন্টার", () => {
  const row = { counterId: "main-desk", receivedByIds: ["u3"] };
  assert.equal(canCloseCounter({ isManager: true, userId: "x", row }), true);
  assert.equal(canCloseCounter({ isManager: false, userId: "u3", row }), true);
  assert.equal(canCloseCounter({ isManager: false, userId: "u9", row }), false);
  assert.equal(canCloseCounter({ isManager: false, userId: "u1", row: { counterId: "u1", receivedByIds: [] } }), true);
  assert.equal(canCloseCounter({ isManager: false, userId: "u1", row: null }), false);
  assert.equal(canCloseCounter({ isManager: false, userId: "", row }), false);
});
