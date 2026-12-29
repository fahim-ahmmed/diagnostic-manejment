import { headers } from "next/headers";
import { auth } from "../auth.js";
import { parseHost, isClinicHost } from "./host.js";
import { getTenantEnv, resolveClinicByParsed } from "./resolve.js";

/**
 * বর্তমান রিকোয়েস্টের tenant + সেশন।
 * নিরাপত্তার জন্য x-forwarded-host ব্যবহার করা হয় না, শুধু Host হেডার
 * (Caddy/Nginx এ Host হেডার অপরিবর্তিত পাঠাতে হবে)।
 */
export async function getTenantContext() {
  const h = await headers();
  const host = h.get("host") || "";
  const parsed = parseHost(host, getTenantEnv());
  const clinic = isClinicHost(parsed) ? await resolveClinicByParsed(parsed) : null;

  let session = null;
  try {
    session = await auth.api.getSession({ headers: h });
  } catch {
    session = null;
  }
  return { host, parsed, clinic, session, user: session?.user ?? null };
}
