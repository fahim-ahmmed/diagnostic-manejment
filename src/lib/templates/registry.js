// টেমপ্লেটের ডিফল্ট কনফিগ (Pure)। প্রতিটা মডিউল নিজের ফাইলে registerTemplateDefault() ডাকে।

export const TEMPLATE_TYPES = ["invoice", "labReport", "appointmentSlip", "discharge"];

const defaults = (globalThis.__templateDefaults ??= new Map());

export function registerTemplateDefault(type, config) {
  if (!TEMPLATE_TYPES.includes(type)) throw new Error(`অজানা টেমপ্লেট টাইপ: ${type}`);
  defaults.set(type, JSON.parse(JSON.stringify(config)));
}

export function getTemplateDefault(type) {
  if (!TEMPLATE_TYPES.includes(type)) throw new Error(`অজানা টেমপ্লেট টাইপ: ${type}`);
  const d = defaults.get(type);
  return d ? JSON.parse(JSON.stringify(d)) : {};
}

export function isTemplateType(type) {
  return TEMPLATE_TYPES.includes(type);
}
