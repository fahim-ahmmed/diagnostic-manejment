// অডিট লগে রাখার আগে ডেটা পরিষ্কার করা (Pure): বড়/স্পর্শকাতর ফিল্ড বাদ, JSON-নিরাপদ।
const DROP_KEYS = new Set(["photo", "logo", "password", "token", "secret", "accessToken", "refreshToken"]);
const MAX_STRING = 500;
const MAX_DEPTH = 5;

export function sanitizeForAudit(value, depth = 0) {
  if (value === null || value === undefined) return value ?? null;
  if (depth > MAX_DEPTH) return "[depth-limit]";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => sanitizeForAudit(v, depth + 1));
  if (typeof value === "object") {
    if (typeof value.toHexString === "function") return value.toHexString(); // ObjectId
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (DROP_KEYS.has(k) || k === "__v") continue;
      out[k] = sanitizeForAudit(v, depth + 1);
    }
    return out;
  }
  return String(value);
}
