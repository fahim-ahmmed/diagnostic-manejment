// প্রোভাইডার বাছাই: সেটিংসের provider নাম + (সেটিংসের secret বা env) থেকে
import { createConsoleProvider } from "./console.js";
import { createBulkSmsBdProvider } from "./bulksmsbd.js";
import { createGreenwebProvider } from "./greenweb.js";

/** secret: moduleSettings.sms.secret, না থাকলে env SMS_<NAME>_API_KEY, তারপর SMS_API_KEY */
export function resolveSecret(settings, env = process.env) {
  const name = String(settings?.provider || "").toUpperCase();
  return settings?.secret || env?.[`SMS_${name}_API_KEY`] || env?.SMS_API_KEY || "";
}

export function resolveSenderId(settings, env = process.env) {
  return settings?.senderId || env?.SMS_SENDER_ID || "";
}

export function getProvider(settings, { env = process.env, fetchImpl, log } = {}) {
  const apiKey = resolveSecret(settings, env);
  const senderId = resolveSenderId(settings, env);
  switch (settings?.provider) {
    case "bulksmsbd":
      return createBulkSmsBdProvider({ apiKey, senderId, fetchImpl });
    case "greenweb":
      return createGreenwebProvider({ apiKey, fetchImpl });
    case "console":
    default:
      return createConsoleProvider({ log });
  }
}
