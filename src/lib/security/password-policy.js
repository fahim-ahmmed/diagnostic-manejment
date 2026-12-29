// পাসওয়ার্ড নীতি (Pure)। Better Auth এর minPasswordLength: 8 এর সাথে মিল রেখে।
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const COMMON = new Set([
  "12345678", "123456789", "1234567890", "password", "password1", "password123", "qwertyui", "qwerty123",
  "iloveyou", "11111111", "00000000", "abcd1234", "admin123", "admin1234", "welcome1", "letmein1",
  "01700000000", "bangladesh", "dhaka1234", "clinic123",
]);

/** ফেরত: { ok:true } | { ok:false, message } (বাংলা বার্তা) */
export function validatePassword(password, { email = "", name = "" } = {}) {
  const p = String(password ?? "");
  if (p.length < PASSWORD_MIN) return { ok: false, message: `পাসওয়ার্ড কমপক্ষে ${PASSWORD_MIN} অক্ষর হতে হবে` };
  if (p.length > PASSWORD_MAX) return { ok: false, message: `পাসওয়ার্ড সর্বোচ্চ ${PASSWORD_MAX} অক্ষর` };
  const lower = p.toLowerCase();
  if (COMMON.has(lower)) return { ok: false, message: "এই পাসওয়ার্ড খুব সহজ, অন্যটা দিন" };
  if (/^(.)\1+$/.test(p)) return { ok: false, message: "একই অক্ষর বারবার দেওয়া যাবে না" };
  const local = String(email).toLowerCase().split("@")[0];
  if (local && local.length >= 4 && lower.includes(local)) {
    return { ok: false, message: "পাসওয়ার্ডে ইমেইলের অংশ রাখা যাবে না" };
  }
  const n = String(name).trim().toLowerCase();
  if (n.length >= 4 && lower === n) return { ok: false, message: "পাসওয়ার্ড নামের সমান হতে পারবে না" };
  if (!/[A-Za-z\u0980-\u09FF]/.test(p) || !/[0-9\u09E6-\u09EF]/.test(p)) {
    return { ok: false, message: "পাসওয়ার্ডে অন্তত একটা অক্ষর ও একটা সংখ্যা থাকতে হবে" };
  }
  return { ok: true };
}

/** এলোমেলো অস্থায়ী পাসওয়ার্ড/টোকেন তৈরির জন্য নয়; শুধু যাচাই। টোকেন তৈরি security/tokens.js এ */
