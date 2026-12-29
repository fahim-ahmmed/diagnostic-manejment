// ডিসকাউন্ট/যেকোনো পূর্ণসংখ্যা পরিমাণ আনুপাতিক ভাগ (Largest Remainder), যাতে ভাগগুলোর যোগফল হুবহু মেলে। (Pure)
// BigInt ব্যবহার: পয়সা × পয়সা গুণফল Number এর নিরাপদ সীমা পার করতে পারে।

/**
 * total কে weights অনুপাতে ভাগ করে। ফেরত অ্যারের যোগফল সবসময় total (যদি যোগফল weight > 0 হয়)।
 * - প্রতিটা অংশ floor(total × w / W); বাকি পয়সাগুলো বড় ভগ্নাংশ আগে (সমান হলে ছোট index আগে)।
 * - weight 0 হলে ওই আইটেম কখনো কিছু পায় না।
 * - total <= 0 বা মোট weight 0 হলে সব শূন্য।
 */
export function allocateLargestRemainder(total, weights) {
  const n = Array.isArray(weights) ? weights.length : 0;
  const out = new Array(n).fill(0);
  let t = Math.trunc(Number(total) || 0);
  if (n === 0 || t === 0) return out;
  if (t < 0) return allocateLargestRemainder(-t, weights).map((x) => -x);

  const w = weights.map((x) => Math.max(0, Math.trunc(Number(x) || 0)));
  const sumW = w.reduce((a, b) => a + b, 0);
  if (sumW === 0) return out;

  const T = BigInt(t);
  const W = BigInt(sumW);
  const rems = [];
  let used = 0;
  for (let i = 0; i < n; i++) {
    const num = T * BigInt(w[i]);
    const q = Number(num / W);
    out[i] = q;
    used += q;
    rems.push({ i, r: num % W });
  }

  let left = t - used;
  rems.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; k < rems.length && left > 0; k++) {
    if (rems[k].r === 0n) break;
    out[rems[k].i] += 1;
    left -= 1;
  }
  return out;
}

/** (amount × num / den) পূর্ণসংখ্যায়, half-up (পরম মানে), চিহ্ন বজায় থাকে। den <= 0 হলে 0 */
export function mulDivRound(amount, num, den) {
  const a = Math.trunc(Number(amount) || 0);
  const n = Math.trunc(Number(num) || 0);
  const d = Math.trunc(Number(den) || 0);
  if (a === 0 || n === 0 || d <= 0) return 0;
  const sign = (a < 0 ? -1 : 1) * (n < 0 ? -1 : 1);
  const A = BigInt(Math.abs(a));
  const N = BigInt(Math.abs(n));
  const D = BigInt(d);
  const q = (A * N * 2n + D) / (2n * D); // half-up
  return sign * Number(q);
}
