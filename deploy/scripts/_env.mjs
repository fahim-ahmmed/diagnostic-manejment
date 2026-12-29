// স্ক্রিপ্টের শেয়ার্ড সেটআপ: MONGODB_URI/MONGODB_DB env থেকে (Docker এ compose দেয়; লোকালে .env.local পড়ে)
import fs from "node:fs";

export function loadEnvFile(path) {
  if (!fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");
if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI সেট নেই");
  process.exit(1);
}
