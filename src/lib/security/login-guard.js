// লগইন POST এর সামনের পাহারা (server-only): রেট-লিমিট + লকআউট + নিষ্ক্রিয় ইউজার।
// ব্যর্থ লগইনে সবসময় একই সাধারণ বার্তা (ইমেইল আছে কিনা বোঝা যায় না)।
import { getNativeDb } from "../db/connect.js";
import { getLimiter } from "./limiter.js";
import { clientIp, loginKeys } from "./rate-limit.js";

const MAX_BODY = 8 * 1024;
const GENERIC = { code: "INVALID_EMAIL_OR_PASSWORD", message: "ইমেইল বা পাসওয়ার্ড ঠিক নয়।" };

export const trustProxy = () => process.env.TRUST_PROXY === "1";

function tooMany(retryAfterMs) {
  const sec = Math.max(Math.ceil(retryAfterMs / 1000), 1);
  return Response.json(
    { ok: false, code: "too_many_attempts", message: `অনেকবার ভুল চেষ্টা হয়েছে। ${Math.ceil(sec / 60)} মিনিট পরে আবার চেষ্টা করুন।`, retryAfterSec: sec },
    { status: 429, headers: { "Retry-After": String(sec) } }
  );
}

async function readEmail(req) {
  try {
    const text = await req.clone().text();
    if (text.length > MAX_BODY) return { tooLarge: true };
    const body = JSON.parse(text);
    return { email: typeof body?.email === "string" ? body.email : "" };
  } catch {
    return { email: "" };
  }
}

async function isDisabled(email) {
  if (!email) return false;
  try {
    const db = await getNativeDb();
    const u = await db.collection("user").findOne({ email: email.trim().toLowerCase() }, { projection: { disabled: 1 } });
    return u?.disabled === true;
  } catch {
    return false;
  }
}

/** handler = Better Auth এর POST হ্যান্ডলার */
export async function guardedSignIn(req, handler, { limiter = getLimiter(), disabledCheck = isDisabled } = {}) {
  const { email, tooLarge } = await readEmail(req);
  if (tooLarge) return Response.json({ ok: false, code: "payload_too_large" }, { status: 413 });

  const ip = clientIp((h) => req.headers.get(h), { trustProxy: trustProxy() });
  const k = loginKeys({ ip, email });
  const items = [k.ipEmail, k.email, k.ip];

  const gate = await limiter.check(items);
  if (!gate.allowed) return tooMany(gate.retryAfterMs);

  if (await disabledCheck(email)) {
    await limiter.fail(items);
    return Response.json(GENERIC, { status: 401 });
  }

  const res = await handler(req);

  if (res.status === 200) {
    await limiter.succeed([k.ipEmail, k.email]);
  } else if (res.status >= 400 && res.status < 500 && res.status !== 429) {
    await limiter.fail(items);
    const again = await limiter.check(items);
    if (!again.allowed) return tooMany(again.retryAfterMs); // এই ভুলেই লক হলে সঙ্গে সঙ্গে জানানো
  }
  return res;
}
