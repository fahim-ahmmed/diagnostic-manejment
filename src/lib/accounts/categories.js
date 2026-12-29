// খরচের ক্যাটাগরি (সম্পাদনযোগ্য, moduleSettings.accounts.expenseCategories) (Pure)
export const DEFAULT_EXPENSE_CATEGORIES = ["বেতন", "ভাড়া", "রিএজেন্ট", "বিদ্যুৎ", "অন্যান্য"];
export const ACCOUNTS_SETTINGS_KEY = "accounts";
export const EXPENSE_METHODS = ["cash", "bkash", "nagad", "card", "bank"];
export const METHOD_LABELS = { cash: "নগদ", bkash: "বিকাশ", nagad: "নগদ (Nagad)", card: "কার্ড", bank: "ব্যাংক" };

/** ফাঁকা/ডুপ্লিকেট বাদ, ট্রিম, সর্বোচ্চ ৩০টি; সব বাদ পড়লে ডিফল্ট */
export function normalizeCategories(list) {
  const seen = new Set();
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const s = String(x ?? "").trim().slice(0, 40);
    const k = s.toLowerCase();
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= 30) break;
  }
  return out.length ? out : [...DEFAULT_EXPENSE_CATEGORIES];
}
