// SMS পাঠানো (সার্ভার)। ক্রম: ফোন যাচাই → লগ (queued, dedupe) → ক্রেডিট কাটা (পরমাণবিক) → প্রোভাইডার → লগ আপডেট;
// প্রোভাইডার ব্যর্থ হলে ক্রেডিট ফেরত। ডাটাবেস সংযোগ কলারের দায়িত্ব (রুট/হ্যান্ডলার আগেই connectDB করে)।
import { AppError } from "../errors.js";
import { scoped } from "../db/scoped.js";
import { isDuplicateKey } from "../db/errors.js";
import SmsLog from "../models/SmsLog.js";
import { normalizeBdPhone } from "../patients/phone.js";
import { countSmsSegments } from "./segments.js";
import { addCredits, deductCredits, writeLedger } from "./credits.js";

export const MAX_SEGMENTS = 10;

const MSG = {
  invalid_phone: "ফোন নম্বর ঠিক নয়",
  empty_text: "মেসেজ ফাঁকা",
  too_long: `মেসেজ খুব বড় (সর্বোচ্চ ${MAX_SEGMENTS} সেগমেন্ট)`,
  insufficient_credits: "SMS ক্রেডিট শেষ, সুপার অ্যাডমিনকে রিচার্জ করতে বলুন",
  provider_error: "গেটওয়ে ত্রুটি",
};

async function failLog(logs, id, errorCode, error) {
  await logs.updateOne({ _id: id }, { $set: { status: "failed", error: error || MSG[errorCode], errorCode, cost: 0 } });
}

/**
 * sendSms(ctx, { to, text, template?, dedupeKey?, ref?, provider, throwOnNoCredits? })
 * ctx = { clinicId, user? }; provider = { name, send({to,text}) -> {ok, providerRef, error} }
 * ফেরত: { ok, status, logId, error?, errorCode?, duplicate?, balanceAfter? }
 * কখনো প্রোভাইডারের এরর ছোঁড়ে না। throwOnNoCredits=true হলে ক্রেডিট না থাকলে AppError(402) ছোঁড়ে।
 */
export async function sendSms(ctx, { to, text, template = "manual", dedupeKey, ref, provider, throwOnNoCredits = false }) {
  const clinicId = ctx.clinicId;
  const logs = scoped(SmsLog, clinicId);
  const body = String(text ?? "");
  const phone = normalizeBdPhone(to);
  const seg = countSmsSegments(body);

  const base = {
    to: phone || String(to ?? ""),
    template,
    body,
    provider: provider?.name,
    segments: seg.segments,
    encoding: seg.encoding,
    dedupeKey: dedupeKey || undefined,
    refType: ref?.type,
    refId: ref?.id,
    createdBy: ctx.user?.id,
  };

  // ফোন/টেক্সট ভুল হলে ক্রেডিট না ছুঁয়ে ব্যর্থ লগ
  const preError = !phone ? "invalid_phone" : seg.segments === 0 ? "empty_text" : seg.segments > MAX_SEGMENTS ? "too_long" : null;

  let log;
  try {
    log = await logs.create({ ...base, status: preError ? "failed" : "queued", errorCode: preError || undefined, error: preError ? MSG[preError] : undefined });
  } catch (err) {
    if (isDuplicateKey(err)) return { ok: true, status: "duplicate", duplicate: true };
    throw err;
  }
  if (preError) return { ok: false, status: "failed", logId: String(log._id), errorCode: preError, error: MSG[preError] };

  // ক্রেডিট কাটা (পরমাণবিক; যথেষ্ট না থাকলে কিছুই কাটে না)
  const cost = seg.segments;
  const balanceAfter = await deductCredits(clinicId, cost);
  if (balanceAfter === null) {
    await failLog(logs, log._id, "insufficient_credits");
    if (throwOnNoCredits) throw new AppError(402, "insufficient_credits", MSG.insufficient_credits);
    return { ok: false, status: "failed", logId: String(log._id), errorCode: "insufficient_credits", error: MSG.insufficient_credits };
  }
  await writeLedger(clinicId, { delta: -cost, balanceAfter, reason: "send", smsLogId: log._id, createdBy: ctx.user?.id });
  await logs.updateOne({ _id: log._id }, { $set: { cost } });

  let result;
  try {
    result = await provider.send({ to: phone, text: body });
  } catch (err) {
    result = { ok: false, providerRef: null, error: `গেটওয়ে ত্রুটি: ${err?.message || err}` };
  }

  if (result?.ok) {
    await logs.updateOne({ _id: log._id }, { $set: { status: "sent", providerRef: result.providerRef || undefined, sentAt: new Date() } });
    return { ok: true, status: "sent", logId: String(log._id), balanceAfter };
  }

  // ব্যর্থ: ক্রেডিট ফেরত
  const refunded = await addCredits(clinicId, cost);
  await writeLedger(clinicId, { delta: cost, balanceAfter: refunded, reason: "refund", smsLogId: log._id, note: "পাঠানো ব্যর্থ", createdBy: ctx.user?.id });
  const error = result?.error || MSG.provider_error;
  await failLog(logs, log._id, "provider_error", error);
  return { ok: false, status: "failed", logId: String(log._id), errorCode: "provider_error", error, balanceAfter: refunded };
}
