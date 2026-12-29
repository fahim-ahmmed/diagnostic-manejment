// মডিউল সেটিংসের key ও মান যাচাই (Pure)
const KEY_RE = /^[a-z][a-zA-Z0-9]{1,30}$/;
const FIELD_RE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;

export function assertValidSettingsKey(key) {
  if (!KEY_RE.test(String(key))) throw new Error(`মডিউল সেটিংসের key ঠিক নয়: ${key}`);
  return key;
}

/** values এর শীর্ষ-স্তরের কী গুলো নিরাপদ কিনা (Mongo এর $ বা . থাকলে বিপদ) */
export function assertValidSettingsValues(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("সেটিংসের মান অবজেক্ট হতে হবে");
  }
  for (const k of Object.keys(values)) {
    if (!FIELD_RE.test(k)) throw new Error(`সেটিংসের ফিল্ডের নাম ঠিক নয়: ${k}`);
  }
  return values;
}
