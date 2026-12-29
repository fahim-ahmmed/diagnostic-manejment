import { auth } from "./auth.js";
import { getNativeDb } from "./db/connect.js";
import { badRequest, conflict, forbidden } from "./errors.js";
import { findMissingDependencies, normalizeModules } from "./config/modules.config.js";
import { parseHost } from "./tenant/host.js";
import { getTenantEnv } from "./tenant/resolve.js";

export const LOCKED_SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL || "ahmmedshihab205@gmail.com"
)
  .trim()
  .toLowerCase();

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
  return db.collection("user");
}

export async function findUserByEmail(email) {
  return (await usersCollection()).findOne({ email: String(email).toLowerCase() });
}

/** Better Auth দিয়ে ইউজার বানিয়ে role/clinicId বসায় (নতুন কোনো super_admin অনুমোদিত নয়) */
export async function createUserWithRole({ name, email, password, role, clinicId }) {
  const lower = String(email).trim().toLowerCase();
  if (role === "super_admin" && lower !== LOCKED_SUPER_ADMIN_EMAIL) {
    throw forbidden("super_admin_locked", "মাদার অ্যাকাউন্ট লক করা আছে। নতুন কোনো মাদার অ্যাকাউন্ট তৈরি করা যাবে না।");
  }
  if (await findUserByEmail(lower)) throw conflict("email_exists", "এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে");

  await auth.api.signUpEmail({ body: { name, email: lower, password } });

  const set = { role, disabled: false };
  if (clinicId) set.clinicId = String(clinicId);
  await (await usersCollection()).updateOne({ email: lower }, { $set: set });
}

export async function superAdminExists() {
  return !!(await (await usersCollection()).findOne({
    role: "super_admin",
    email: LOCKED_SUPER_ADMIN_EMAIL,
  }));
}

/**
 * একমাত্র নির্ধারিত মাদার অ্যাকাউন্ট (LOCKED_SUPER_ADMIN_EMAIL) নিশ্চিত করে।
 * পাসওয়ার্ড কখনোই কোডে থাকবে না—শুধু SUPER_ADMIN_PASSWORD এনভায়রনমেন্ট ভ্যারিয়েবল থেকে নিরাপদে তৈরি হবে।
 */
export async function ensureLockedSuperAdmin() {
  try {
    const col = await usersCollection();
    // অন্য কোনো পুরোনো super_admin থাকলে নিষ্ক্রিয় করি (একমাত্র নির্ধারিত ইমেইল ছাড়া কেউ ঢুকতে পারবে না)
    await col.updateMany(
      { role: "super_admin", email: { $ne: LOCKED_SUPER_ADMIN_EMAIL } },
      { $set: { disabled: true, role: "none" } }
    );

    const existing = await col.findOne({ email: LOCKED_SUPER_ADMIN_EMAIL });
    if (existing) {
      if (existing.role !== "super_admin" || existing.disabled === true) {
        await col.updateOne(
          { _id: existing._id },
          { $set: { role: "super_admin", disabled: false } }
        );
      }
      return true;
    }

    const envPassword = (process.env.SUPER_ADMIN_PASSWORD || "").trim();
    if (!envPassword || envPassword.length < 8) {
      return false;
    }

    await auth.api.signUpEmail({
      body: {
        name: "Mother Controller",
        email: LOCKED_SUPER_ADMIN_EMAIL,
        password: envPassword,
      },
    });
    await col.updateOne(
      { email: LOCKED_SUPER_ADMIN_EMAIL },
      { $set: { role: "super_admin", disabled: false } }
    );
    return true;
  } catch (err) {
    console.error("[super-admin] ensureLockedSuperAdmin error:", err?.message || err);
    return false;
  }
}

export async function deleteUserByEmail(email) {
  await (await usersCollection()).deleteOne({ email: String(email).toLowerCase() });
}
