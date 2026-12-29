// ক্যাশহীন সরাসরি ডাটাবেস লুকআপ (random Host দিয়ে ক্যাশ ভরানো যাবে না)। server-only।
import Clinic from "../models/Clinic.js";

export async function clinicDomainLookup({ slug, domain }) {
  if (slug) return !!(await Clinic.exists({ slug }));
  if (domain) return !!(await Clinic.exists({ customDomain: { $in: [domain, `www.${domain}`] } }));
  return false;
}
