// Better Auth এর Mongo অ্যাডাপ্টার ভার্সন ভেদে id ObjectId বা স্ট্রিং রাখে; দুটো রূপেই খোঁজা হয়।
import { ObjectId } from "mongodb";

export function idVariants(id) {
  const s = String(id ?? "");
  const out = [s];
  if (/^[a-f0-9]{24}$/i.test(s)) out.push(new ObjectId(s));
  return out;
}

export function isPlausibleId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(id);
}
