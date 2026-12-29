import { connectDB } from "../db/connect.js";
import Clinic from "../models/Clinic.js";
import { parseHost } from "./host.js";

const TTL_MS = 60_000;
const cache = (globalThis.__clinicCache ??= new Map());

export function getTenantEnv() {
  return { rootDomain: process.env.ROOT_DOMAIN, adminHost: process.env.ADMIN_HOST };
}

export function serializeClinic(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    customDomain: doc.customDomain || "",
    status: doc.status,
    plan: doc.plan,
    modules: { ...(doc.modules || {}) },
    limits: { ...(doc.limits || {}) },
    contact: { ...(doc.contact || {}) },
    theme: { ...(doc.theme || {}) },
    settings: { ...(doc.settings || {}) },
    subscription: {
      startsAt: doc.subscription?.startsAt ?? null,
      expiresAt: doc.subscription?.expiresAt ?? null,
      graceDays: doc.subscription?.graceDays ?? 7,
    },
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

export function invalidateClinicCache() {
  cache.clear();
}

/** parsed (parseHost এর ফলাফল) থেকে ক্লিনিক খুঁজে দেয়; ৬০ সেকেন্ড ক্যাশ */
export async function resolveClinicByParsed(parsed) {
  let key;
  let query;
  if (parsed.type === "subdomain") {
    key = `slug:${parsed.slug}`;
    query = { slug: parsed.slug };
  } else if (parsed.type === "custom") {
    key = `domain:${parsed.domain}`;
    query = { customDomain: { $in: [parsed.domain, `www.${parsed.domain}`] } };
  } else {
    return null;
  }

  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;

  await connectDB();
  const doc = await Clinic.findOne(query).lean();
  const value = serializeClinic(doc);
  cache.set(key, { value, exp: Date.now() + TTL_MS });
  return value;
}

/** Better Auth এর trustedOrigins এর জন্য: এই host আমাদের পরিচিত tenant কিনা */
export async function isKnownTenantHost(host) {
  const parsed = parseHost(host, getTenantEnv());
  if (parsed.type === "admin" || parsed.type === "root") return true;
  if (parsed.type === "subdomain" || parsed.type === "custom") {
    return !!(await resolveClinicByParsed(parsed));
  }
  return false;
}
