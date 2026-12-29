// Caddy On-Demand TLS এর "ask" যাচাই (লজিক Pure; ক্লিনিক খোঁজা lookup হিসেবে ইনজেক্ট করা হয়)।
// 200 দেওয়া হবে শুধু: অ্যাডমিন হোস্ট, রুট ডোমেইন (ও www), বিদ্যমান ক্লিনিকের slug সাবডোমেইন, বিদ্যমান ক্লিনিকের customDomain (ও www)।
import { parseHost, stripPort } from "../tenant/host.js";

const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** ইনপুট যাচাই: ছোট হাতের হোস্টনেম (পোর্ট/স্কিম/পাথ/IP নয়), অন্যথায় null */
export function normalizeDomainParam(input) {
  if (typeof input !== "string") return null;
  const d = input.trim().toLowerCase().replace(/\.$/, "");
  if (!d || d.length > 253) return null;
  if (IPV4_RE.test(d)) return null;
  if (!HOST_RE.test(d)) return null;
  return d;
}

/**
 * lookup: async ({ slug } | { domain }) => boolean
 * env: { rootDomain, adminHost } (পোর্ট থাকলে কেটে নেওয়া হয়: সার্টিফিকেটের SNI তে পোর্ট থাকে না)
 */
export async function isKnownDomain(rawDomain, { rootDomain, adminHost, lookup }) {
  const domain = normalizeDomainParam(rawDomain);
  if (!domain) return false;
  const parsed = parseHost(domain, { rootDomain: stripPort(rootDomain || ""), adminHost: stripPort(adminHost || "") });
  switch (parsed.type) {
    case "admin":
    case "root":
      return true;
    case "subdomain":
      return !!(await lookup({ slug: parsed.slug }));
    case "custom":
      return !!(await lookup({ domain: parsed.domain }));
    default:
      return false;
  }
}
