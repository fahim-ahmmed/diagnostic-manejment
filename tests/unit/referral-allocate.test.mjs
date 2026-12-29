import test from "node:test";
import assert from "node:assert/strict";
import { allocateLargestRemainder, mulDivRound } from "../../src/lib/referral/allocate.js";

const sum = (a) => a.reduce((x, y) => x + y, 0);

test("allocate: সমান ভাগে অবশিষ্ট পয়সা আগের index এ", () => {
  assert.deepEqual(allocateLargestRemainder(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocateLargestRemainder(10, [1, 1, 1]), [4, 3, 3]);
});

test("allocate: বড় ভগ্নাংশ আগে পায়", () => {
  // 1 পয়সা, ওজন 3:7 → ভগ্নাংশ 0.3 বনাম 0.7 → দ্বিতীয়টা
  assert.deepEqual(allocateLargestRemainder(1, [3, 7]), [0, 1]);
  // 100 × [333,333,334]/1000 → 33.3, 33.3, 33.4 → বাকি 1 পায় তৃতীয়টা
  assert.deepEqual(allocateLargestRemainder(100, [333, 333, 334]), [33, 33, 34]);
});

test("allocate: নিখুঁত ভাগ, শূন্য ওজন, শূন্য/ঋণাত্মক মোট", () => {
  assert.deepEqual(allocateLargestRemainder(5, [1, 2, 2]), [1, 2, 2]);
  assert.deepEqual(allocateLargestRemainder(7, [0, 5, 0]), [0, 7, 0]);
  assert.deepEqual(allocateLargestRemainder(0, [5, 5]), [0, 0]);
  assert.deepEqual(allocateLargestRemainder(10, [0, 0]), [0, 0]);
  assert.deepEqual(allocateLargestRemainder(10, []), []);
  assert.deepEqual(allocateLargestRemainder(-10, [1, 1]), [-5, -5]);
});

test("allocate: যোগফল সবসময় হুবহু মেলে, কোনো অংশ ওজনের বেশি নয় (র‍্যান্ডম 2000 কেস)", () => {
  let s = 12345;
  const rnd = (n) => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s % n;
  };
  for (let k = 0; k < 2000; k++) {
    const n = 1 + rnd(8);
    const w = Array.from({ length: n }, () => rnd(5) === 0 ? 0 : 1 + rnd(200000));
    const W = sum(w);
    if (W === 0) continue;
    const total = rnd(W + 1);
    const out = allocateLargestRemainder(total, w);
    assert.equal(sum(out), total, JSON.stringify({ total, w, out }));
    out.forEach((x, i) => assert.ok(x >= 0 && x <= w[i], `part ${i}`));
  }
});

test("allocate: বিশাল পরিমাণেও Number ওভারফ্লো নেই (BigInt)", () => {
  const out = allocateLargestRemainder(9_000_000_000, [9_000_000_000, 9_000_000_000]);
  assert.deepEqual(out, [4_500_000_000, 4_500_000_000]);
});

test("mulDivRound: half-up ও চিহ্ন", () => {
  assert.equal(mulDivRound(7200, 36000, 72000), 3600);
  assert.equal(mulDivRound(1, 1, 2), 1); // 0.5 → 1
  assert.equal(mulDivRound(1, 1, 3), 0);
  assert.equal(mulDivRound(-7200, 36000, 72000), -3600);
  assert.equal(mulDivRound(5, 1, 0), 0);
  assert.equal(mulDivRound(0, 5, 5), 0);
});
