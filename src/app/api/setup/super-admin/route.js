import crypto from "node:crypto";
import { apiRoute, json } from "@/lib/api.js";
import { forbidden, conflict } from "@/lib/errors.js";
import { setupSchema } from "@/lib/validators/clinic.js";
import { createUserWithRole, superAdminExists } from "@/lib/clinics.js";

function tokenMatches(given) {
  const expected = process.env.SETUP_TOKEN || "";
  if (!expected || expected.startsWith("change-me")) return false;
  const a = Buffer.from(String(given));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const POST = apiRoute(async (req) => {
  const body = setupSchema.parse(await req.json());
  if (await superAdminExists()) throw conflict("already_setup", "Super Admin আগেই তৈরি হয়ে গেছে");
  if (!tokenMatches(body.token)) throw forbidden("bad_setup_token", "সেটআপ টোকেন ভুল (বা .env এ বদলানো হয়নি)");

  await createUserWithRole({
    name: body.name,
    email: body.email,
    password: body.password,
    role: "super_admin",
  });
  return json({ ok: true });
});
