// Pure, edge-safe: middleware থেকেও ব্যবহার হয়। কোনো next/* বা DB import নেই।

export const RESERVED_SLUGS = [
  "admin", "www", "api", "app", "super-admin", "superadmin", "static",
  "assets", "mail", "ftp", "cdn", "dashboard", "login", "setup", "support",
];

export function normalizeHost(host = "") {
  return String(host).trim().toLowerCase().replace(/\.$/, "");
}

export function stripPort(host = "") {
  return String(host).replace(/:\d+$/, "");
}

/**
 * Host থেকে tenant ধরন বের করে।
 * type: admin | root | subdomain | custom | unknown
 */
export function parseHost(rawHost, { rootDomain, adminHost } = {}) {
  const host = normalizeHost(rawHost);
  const root = normalizeHost(rootDomain);
  const admin = normalizeHost(adminHost);

  if (!host) return { type: "unknown", host };
  if (admin && host === admin) return { type: "admin", host };
  if (root && (host === root || host === `www.${root}`)) return { type: "root", host };

  if (root && host.endsWith(`.${root}`)) {
    const slug = host.slice(0, -(root.length + 1));
    if (slug && !slug.includes(".") && !RESERVED_SLUGS.includes(slug)) {
      return { type: "subdomain", slug, host };
    }
    return { type: "unknown", host };
  }

  const domain = stripPort(host).replace(/^www\./, "");
  return { type: "custom", domain, host };
}

export function isClinicHost(parsed) {
  return parsed?.type === "subdomain" || parsed?.type === "custom";
}
