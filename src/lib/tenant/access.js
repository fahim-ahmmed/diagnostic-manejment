// ক্লিনিকের সাবস্ক্রিপশন/স্ট্যাটাস অনুযায়ী প্রবেশাধিকার (pure function)

const DAY = 24 * 60 * 60 * 1000;

export function evaluateClinicAccess(clinic, now = new Date()) {
  if (!clinic) return { allowed: false, reason: "not_found" };
  if (clinic.status === "suspended") return { allowed: false, reason: "suspended" };
  if (clinic.status !== "active" && clinic.status !== "trial") {
    return { allowed: false, reason: "invalid_status" };
  }

  const expiresAt = clinic.subscription?.expiresAt ? new Date(clinic.subscription.expiresAt) : null;
  if (expiresAt && !Number.isNaN(expiresAt.getTime())) {
    const graceMs = (clinic.subscription?.graceDays ?? 0) * DAY;
    const t = now.getTime();
    if (t > expiresAt.getTime() + graceMs) return { allowed: false, reason: "expired", expiresAt };
    if (t > expiresAt.getTime()) return { allowed: true, reason: "grace", expiresAt };
  }
  return { allowed: true, reason: "ok", expiresAt };
}
