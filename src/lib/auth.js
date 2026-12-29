import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { MongoClient } from "mongodb";
import { isKnownTenantHost } from "./tenant/resolve.js";
import { idVariants } from "./security/ids.js";

// Better Auth এর নিজস্ব Mongo কানেকশন (Mongoose থেকে আলাদা, একই ডাটাবেসে লেখে)
const client = (globalThis.__authMongoClient ??= new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017"
));
const db = client.db(process.env.MONGODB_DB || "diagnostic_saas");

const LOCKED_SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || "ahmmedshihab205@gmail.com").trim().toLowerCase();

function resolveBaseURL() {
  const raw = (process.env.BETTER_AUTH_URL || "").trim().replace(/\/+$/, "");
  if (raw && /^https?:\/\/[^\s]+$/.test(raw)) return raw;
  const vercelUrl = (process.env.VERCEL_URL || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (vercelUrl && !/\s/.test(vercelUrl)) return "https://" + vercelUrl;
  const rootDomain = (process.env.ROOT_DOMAIN || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (rootDomain && !rootDomain.includes("localhost") && !/\s/.test(rootDomain)) return "https://" + rootDomain;
  return "http://localhost:3000";
}

export const auth = betterAuth({
  baseURL: resolveBaseURL(),
  database: mongodbAdapter(db),
  secret: process.env.BETTER_AUTH_SECRET,

  emailAndPassword: {
    enabled: true,
    autoSignIn: false, // সার্ভার থেকে স্টাফ বানালে নিজে থেকে লগইন হবে না
    minPasswordLength: 8,
  },

  user: {
    additionalFields: {
      // input: false = ক্লায়েন্ট এগুলো নিজে সেট করতে পারে না
      role: { type: "string", required: false, defaultValue: "none", input: false },
      clinicId: { type: "string", required: false, input: false },
      // Phase 9: নিষ্ক্রিয় স্টাফ লগইন করতে পারে না (src/lib/staff/service.js এ বসে)
      disabled: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24, // সক্রিয় থাকলে দিনে একবার মেয়াদ বাড়ে
  },

  // Phase 9 নিরাপত্তা: কুকি host-only (crossSubDomainCookies নেই, তাই এক ক্লিনিকের কুকি অন্য সাবডোমেইনে যায় না),
  // httpOnly + SameSite=Lax, প্রোডাকশনে Secure (__Secure- প্রিফিক্সসহ)।
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    cookiePrefix: "diag",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
  },

  // Better Auth এর নিজস্ব লিমিটার দ্বিতীয় স্তর (প্রধান লগইন লকআউট src/lib/security/login-guard.js এ)
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: { "/change-password": { window: 300, max: 5 } },
  },

  // নিষ্ক্রিয় ইউজারের নতুন সেশন তৈরিই হতে দেওয়া হয় না (লগইন-গার্ডের পেছনে দ্বিতীয় প্রতিরক্ষা)
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          try {
            const u = await db.collection("user").findOne(
              { _id: { $in: idVariants(session.userId) } },
              { projection: { disabled: 1, role: 1, email: 1 } }
            );
            if (u?.disabled === true) return false;
            if (u?.role === "super_admin" && String(u?.email || "").trim().toLowerCase() !== LOCKED_SUPER_ADMIN_EMAIL) {
              return false;
            }
          } catch (err) {
            console.error("[auth] disabled-check এরর:", err?.message || err);
          }
        },
      },
    },
  },

  // প্রতিটা ক্লিনিকের ডোমেইন আলাদা, তাই origin ডাটাবেস দেখে যাচাই হয়।
  // নোট: আপনার ইনস্টল করা better-auth ভার্সনের ডকুমেন্টেশনে trustedOrigins এর function রূপ নিশ্চিত করে নিন।
  trustedOrigins: async (request) => {
    const origin = request?.headers?.get?.("origin");
    if (!origin) return [];
    try {
      const url = new URL(origin);
      return (await isKnownTenantHost(url.host)) ? [origin] : [];
    } catch {
      return [];
    }
  },
});
