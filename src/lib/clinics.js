import { auth } from "./auth.js";
import { getNativeDb } from "./db/connect.js";
import { badRequest, conflict } from "./errors.js";
import { findMissingDependencies, normalizeModules } from "./config/modules.config.js";
import { parseHost } from "./tenant/host.js";
import { getTenantEnv } from "./tenant/resolve.js";

/** মডিউল তালিকা normalize + নির্ভরতা যাচাই; ভুল হলে 400 */
export function validatedModules(input) {
  const modules = normalizeModules(input);
  const problems = findMissingDependencies(modules);
  if (problems.length) {
    const msg = problems.map((p) => `${p.module} এর জন্য ${p.missing.join(", ")} লাগবে`).join("; ");
    throw badRequest("module_dependency", msg);
  }
  return modules;
}

/** কাস্টম ডোমেইন যেন আমাদের নিজের হোস্টের সাথে না মেলে */
export function assertCustomDomainAllowed(domain) {
  if (!domain) return;
  const env = getTenantEnv();
  const parsed = parseHost(domain, env);
  if (parsed.type !== "custom") {
    throw badRequest("domain_reserved", "এই ডোমেইন সিস্টেমের নিজস্ব হোস্টের সাথে মিলে যায়");
  }
}

async function usersCollection() {
  const db = await getNativeDb();
  return db.collection("user"); // Better Auth এর ডিফল্ট কালেকশন
}

export async function findUserByEmail(email) {
  return (await usersCollection()).findOne({ email: String(email).toLowerCase() });
}

/** Better Auth দিয়ে ইউজার বানিয়ে role/clinicId বসায় (সাইন-আপ API পাবলিকে বন্ধ, তাই সার্ভার থেকেই) */
export async function createUserWithRole({ name, email, password, role, clinicId }) {
  const lower = String(email).toLowerCase();
  if (await findUserByEmail(lower)) throw conflict("email_exists", "এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে");

  await auth.api.signUpEmail({ body: { name, email: lower, password } });

  const set = { role };
  if (clinicId) set.clinicId = String(clinicId);
  await (await usersCollection()).updateOne({ email: lower }, { $set: set });
}

export async function superAdminExists() {
  return !!(await (await usersCollection()).findOne({ role: "super_admin" }));
}

export async function deleteUserByEmail(email) {
  await (await usersCollection()).deleteOne({ email: String(email).toLowerCase() });
}
