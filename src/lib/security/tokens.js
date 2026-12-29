// পাসওয়ার্ড রিসেট টোকেন: র‍্যান্ডম ৩২ বাইট, ডাটাবেসে শুধু SHA-256 হ্যাশ থাকে (Pure + node:crypto)।
import crypto from "node:crypto";

export const RESET_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function generateToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function isWellFormedToken(token) {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}
