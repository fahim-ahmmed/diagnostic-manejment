// CSRF এর দ্বিতীয় স্তর (Pure, Edge-safe)। প্রথম স্তর: SameSite=Lax কুকি।
// অনিরাপদ মেথডে (POST/PUT/PATCH/DELETE) ক্রস-সাইট ব্রাউজার রিকোয়েস্ট ফেরত দেয়।
// কুকিহীন টুল (curl, সার্ভার-টু-সার্ভার) Origin/Sec-Fetch-Site পাঠায় না, তাদের আটকানো হয় না (কুকি না থাকলে কোনো সেশনও নেই)।

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function checkCsrf({ method, origin, host, secFetchSite }) {
  if (!UNSAFE.has(String(method).toUpperCase())) return { ok: true };

  if (origin !== undefined && origin !== null && origin !== "") {
    let originHost;
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return { ok: false, reason: "bad_origin" };
    }
    if (originHost !== String(host || "").toLowerCase()) return { ok: false, reason: "cross_origin" };
    return { ok: true };
  }

  if (secFetchSite && !["same-origin", "none"].includes(String(secFetchSite).toLowerCase())) {
    return { ok: false, reason: "cross_site_fetch" };
  }
  return { ok: true };
}

/** যেসব পাথে এই চেক চলে: /api/* (Better Auth নিজের origin চেক করে, internal সার্ভার-টু-সার্ভার) */
export function csrfAppliesTo(pathname) {
  if (!pathname.startsWith("/api/")) return false;
  if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/internal/")) return false;
  return true;
}
