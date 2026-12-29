// ক্যাশ ক্লোজিং এর হিসাব (Pure)
const int = (v) => Math.trunc(Number(v) || 0);
const idStr = (v) => (v === null || v === undefined || v === "" ? "" : String(v));

export const DEFAULT_COUNTER = "main";

/** পেমেন্ট কোন কাউন্টারের: counterId, না থাকলে গ্রহণকারী ইউজার, না থাকলে "main" */
export function counterKeyOf(payment) {
  return idStr(payment?.counterId) || idStr(payment?.receivedBy) || DEFAULT_COUNTER;
}

/**
 * দিনের পেমেন্ট থেকে কাউন্টার-ভিত্তিক প্রত্যাশিত নগদ।
 * শুধু method=cash। expected = নগদ পেমেন্ট − নগদ রিফান্ড।
 */
export function cashExpectedByCounter(payments = []) {
  const map = new Map();
  for (const p of payments) {
    if (p?.method !== "cash") continue;
    if (p.type !== "payment" && p.type !== "refund") continue;
    const key = counterKeyOf(p);
    const row = map.get(key) ?? { counterId: key, label: "", cashIn: 0, cashRefund: 0, expected: 0, count: 0, receivedByIds: [] };
    const amt = Math.max(0, int(p.amount));
    if (p.type === "payment") row.cashIn += amt;
    else row.cashRefund += amt;
    row.count += 1;
    const rb = idStr(p.receivedBy);
    if (rb && !row.receivedByIds.includes(rb)) row.receivedByIds.push(rb);
    if (!row.label && p.receivedByName) row.label = String(p.receivedByName);
    map.set(key, row);
  }
  const rows = [...map.values()].map((r) => ({ ...r, label: r.label || r.counterId, expected: r.cashIn - r.cashRefund }));
  return rows.sort((a, b) => String(a.label).localeCompare(String(b.label)));
}

/**
 * ক্লোজিং যাচাই: counted পূর্ণসংখ্যা ≥ 0; পার্থক্য ≠ 0 হলে কারণ (note) আবশ্যক।
 * difference = counted − expected (ঋণাত্মক = ঘাটতি)
 */
export function evaluateClosing({ expected, counted, note }) {
  const e = int(expected);
  if (counted === null || counted === undefined || !Number.isInteger(Number(counted)) || Number(counted) < 0) {
    return { ok: false, code: "invalid_counted", message: "গণনা করা নগদ সঠিক নয়" };
  }
  const c = Number(counted);
  const difference = c - e;
  const n = String(note ?? "").trim();
  if (difference !== 0 && n.length < 3) {
    return { ok: false, code: "note_required", message: "নগদে পার্থক্য আছে, কারণ লিখুন", difference };
  }
  return { ok: true, expected: e, counted: c, difference };
}

/** শুধু cashClose অনুমতি থাকা ইউজার (accounts.manage ছাড়া) কেবল সেই কাউন্টার বন্ধ করতে পারে যেখানে সে নিজে টাকা নিয়েছে */
export function canCloseCounter({ isManager, userId, row }) {
  if (isManager) return true;
  if (!row) return false;
  const uid = idStr(userId);
  return !!uid && (row.counterId === uid || (row.receivedByIds ?? []).includes(uid));
}
