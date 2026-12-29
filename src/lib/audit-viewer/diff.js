// অডিট লগের before/after তুলনা (Pure)। নেস্টেড অবজেক্ট সমতল পাথে ভেঙে পার্থক্য দেখায়।

const MAX_ROWS = 300;

function flatten(value, prefix, out, depth = 0) {
  if (value === null || value === undefined || typeof value !== "object" || depth > 6) {
    out.set(prefix || "(মান)", value ?? null);
    return;
  }
  const entries = Array.isArray(value) ? value.map((v, i) => [`[${i}]`, v]) : Object.entries(value);
  if (!entries.length) {
    out.set(prefix || "(মান)", Array.isArray(value) ? [] : {});
    return;
  }
  for (const [k, v] of entries) {
    const path = prefix ? (k.startsWith("[") ? `${prefix}${k}` : `${prefix}.${k}`) : k;
    flatten(v, path, out, depth + 1);
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * diffObjects(before, after) → [{ path, kind: 'added'|'removed'|'changed'|'same', before, after }]
 * 'same' কেবল includeSame=true হলে। before/after যেকোনোটা null হলে (তৈরি/মোছা) সব ফিল্ড added/removed।
 */
export function diffObjects(before, after, { includeSame = false } = {}) {
  const b = new Map();
  const a = new Map();
  if (before !== null && before !== undefined) flatten(before, "", b);
  if (after !== null && after !== undefined) flatten(after, "", a);

  const paths = [...new Set([...b.keys(), ...a.keys()])].sort();
  const rows = [];
  for (const path of paths) {
    const inB = b.has(path);
    const inA = a.has(path);
    if (inB && !inA) rows.push({ path, kind: "removed", before: b.get(path), after: undefined });
    else if (!inB && inA) rows.push({ path, kind: "added", before: undefined, after: a.get(path) });
    else if (!same(b.get(path), a.get(path))) rows.push({ path, kind: "changed", before: b.get(path), after: a.get(path) });
    else if (includeSame) rows.push({ path, kind: "same", before: b.get(path), after: a.get(path) });
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}

/** ডিফ সারির মান দেখানোর টেক্সট */
export function formatDiffValue(v) {
  if (v === undefined) return "";
  if (v === null) return "null";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}
