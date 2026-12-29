// /api/internal/* এর অনুমতি (Pure)।
// নিয়ম: INTERNAL_SECRET সেট থাকলে হেডার x-internal-secret (বা Caddy এর জন্য ?token=) মিলতে হবে।
// সেট না থাকলে শুধু লোকালহোস্ট: Host লুপব্যাক এবং কোনো proxy হেডার নেই (প্রক্সির পেছনের পাবলিক রিকোয়েস্ট এতে আটকে যায়)।
import crypto from "node:crypto";

export function safeEqual(a, b) {
  const x = crypto.createHash("sha256").update(String(a ?? "")).digest();
  const y = crypto.createHash("sha256").update(String(b ?? "")).digest();
  return crypto.timingSafeEqual(x, y);
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function hostnameOnly(host = "") {
  const h = String(host).trim().toLowerCase();
  if (h.startsWith("[")) return h.slice(0, h.indexOf("]") + 1);
  return h.replace(/:\d+$/, "");
}

export function isInternalAuthorized({ secret, headerValue, tokenParam, host, hasProxyHeaders = false }) {
  const configured = String(secret || "");
  if (configured && !configured.startsWith("change-me")) {
    if (configured.length < 16) return false; // দুর্বল সিক্রেট গ্রহণযোগ্য নয়
    if (headerValue && safeEqual(headerValue, configured)) return true;
    if (tokenParam && safeEqual(tokenParam, configured)) return true;
    return false;
  }
  return LOOPBACK.has(hostnameOnly(host)) && !hasProxyHeaders;
}
