// পাসওয়ার্ড রিসেট লিংক (server-only)। ইমেইল সার্ভার নেই, তাই অ্যাডমিন লিংক পেয়ে নিজে স্টাফকে পাঠায়।
// নিয়ম: টোকেন র‍্যান্ডম ২৫৬ বিট, ডাটাবেসে হ্যাশ, ২৪ ঘণ্টার মেয়াদ, একবারই ব্যবহার, নতুন লিংক পুরনোগুলো বাতিল করে।
import PasswordResetToken from "../models/PasswordResetToken.js";
import { scoped } from "../db/scoped.js";
import { badRequest, notFound } from "../errors.js";
import { generateToken, hashToken, isWellFormedToken, RESET_TOKEN_TTL_MS } from "../security/tokens.js";
import { validatePassword } from "../security/password-policy.js";

export async function createResetLink({ staff, clinic, actor, userId, now = new Date() }) {
  const user = await staff.findInClinic(clinic.id, userId);
  if (!user || user.disabled === true) throw notFound("staff_not_found", "স্টাফ পাওয়া যায়নি");

  const tokens = scoped(PasswordResetToken, clinic.id);
  await tokens.deleteMany({ userId: String(user._id), usedAt: null });

  const token = generateToken();
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);
  await tokens.create({
    userId: String(user._id), tokenHash: hashToken(token), expiresAt,
    createdBy: actor?.id, createdByName: actor?.name || "",
  });
  return { token, expiresAt, userName: user.name, userId: String(user._id) };
}

/** পেজে দেখানোর আগে: লিংকটা এখনো চালু কিনা (কোনো তথ্য ফাঁস না করে শুধু bool) */
export async function isResetTokenUsable(clinicId, token, now = new Date()) {
  if (!isWellFormedToken(token)) return false;
  const doc = await scoped(PasswordResetToken, clinicId)
    .findOne({ tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: now } })
    .lean();
  return !!doc;
}

/**
 * পাসওয়ার্ড বদলানো। আগে পাসওয়ার্ড নীতি যাচাই (ভুল পাসওয়ার্ডে টোকেন নষ্ট হয় না),
 * তারপর টোকেন "দাবি" (atomic, একবারই), তারপর পাসওয়ার্ড সেট; সেটে ব্যর্থ হলে টোকেন ফেরত।
 */
export async function redeemResetToken({ staff, clinicId, token, password, now = new Date() }) {
  if (!isWellFormedToken(token)) throw badRequest("invalid_token", "লিংকটা সঠিক নয় বা মেয়াদ শেষ");
  const pw = validatePassword(password);
  if (!pw.ok) throw badRequest("weak_password", pw.message);

  const tokens = scoped(PasswordResetToken, clinicId);
  const claimed = await tokens
    .findOneAndUpdate({ tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: now } }, { $set: { usedAt: now } }, { new: false })
    .lean();
  if (!claimed) throw badRequest("invalid_token", "লিংকটা সঠিক নয় বা মেয়াদ শেষ");

  try {
    const user = await staff.setPassword({ clinicId, userId: claimed.userId, password });
    return { user, userId: claimed.userId };
  } catch (err) {
    await tokens.updateOne({ _id: claimed._id }, { $set: { usedAt: null } }).catch(() => {});
    throw err;
  }
}
