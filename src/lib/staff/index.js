// প্রোডাকশন ওয়্যারিং (server-only): আসল Better Auth ও ডাটাবেস ইনজেক্ট করে
import { auth } from "../auth.js";
import { getNativeDb } from "../db/connect.js";
import { createUserWithRole } from "../clinics.js";
import { createStaffService } from "./service.js";

export async function getStaffService() {
  const db = await getNativeDb();
  return createStaffService({
    db,
    createUser: createUserWithRole,
    hashPassword: async (password) => (await auth.$context).password.hash(password),
  });
}
