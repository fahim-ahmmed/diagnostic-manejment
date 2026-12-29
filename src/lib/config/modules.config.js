// ক্লিনিক অনুযায়ী অন/অফ করার মডিউল। নতুন মডিউল = এখানে নতুন key + flag (ডিফল্ট off)।

export const MODULES = {
  opd:           { label: "সিরিয়াল/অ্যাপয়েন্টমেন্ট", deps: [] },
  tests:         { label: "টেস্ট ক্যাটালগ",            deps: [] },
  billing:       { label: "বিলিং/ইনভয়েস",             deps: [] },
  referral:      { label: "রেফারেল কমিশন",             deps: ["billing"] },
  lab:           { label: "ল্যাব ও রিপোর্ট",           deps: ["billing", "tests"] },
  accounts:      { label: "হিসাব (Accounts)",          deps: ["billing"] },
  inpatient:     { label: "রোগী ভর্তি",                deps: ["billing"] },
  delivery:      { label: "ডেলিভারি",                  deps: ["inpatient"] },
  ot:            { label: "অপারেশন থিয়েটার",          deps: ["inpatient"] },
  sms:           { label: "SMS",                       deps: [] },
  analytics:     { label: "অ্যানালিটিক্স",             deps: [] },
};

export const MODULE_KEYS = Object.keys(MODULES);

export function emptyModules() {
  return Object.fromEntries(MODULE_KEYS.map((k) => [k, false]));
}

/** অজানা key বাদ, সব key boolean */
export function normalizeModules(input = {}) {
  const out = emptyModules();
  for (const k of MODULE_KEYS) out[k] = input?.[k] === true;
  return out;
}

/** চালু মডিউলের নির্ভরতা বাদ পড়লে তালিকা ফেরত দেয় */
export function findMissingDependencies(modules) {
  const problems = [];
  for (const k of MODULE_KEYS) {
    if (!modules?.[k]) continue;
    const missing = MODULES[k].deps.filter((d) => !modules[d]);
    if (missing.length) problems.push({ module: k, missing });
  }
  return problems;
}

/** একটা মডিউল অন করলে তার নির্ভরতাগুলোও অন (recursive) */
export function enableWithDependencies(modules, key) {
  const out = { ...normalizeModules(modules) };
  const enable = (k) => {
    if (out[k]) return;
    out[k] = true;
    MODULES[k].deps.forEach(enable);
  };
  if (MODULES[key]) enable(key);
  return out;
}

/** একটা মডিউল অফ করলে যেগুলো এর ওপর নির্ভরশীল সেগুলোও অফ (recursive) */
export function disableWithDependents(modules, key) {
  const out = { ...normalizeModules(modules) };
  const disable = (k) => {
    if (!out[k]) return;
    out[k] = false;
    MODULE_KEYS.filter((m) => MODULES[m].deps.includes(k)).forEach(disable);
  };
  if (MODULES[key]) disable(key);
  return out;
}

export function isModuleEnabled(clinic, key) {
  return clinic?.modules?.[key] === true;
}
