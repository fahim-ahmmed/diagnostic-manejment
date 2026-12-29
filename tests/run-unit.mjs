// tests/unit/*.test.mjs সব নিজে খুঁজে চালায় (নতুন টেস্ট ফাইল যোগ করলে package.json বদলাতে হয় না)
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = new URL("./unit/", import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".test.mjs"))
  .sort()
  .map((f) => fileURLToPath(new URL(f, dir)));

if (!files.length) {
  console.error("কোনো ইউনিট টেস্ট ফাইল পাওয়া যায়নি");
  process.exit(1);
}
const res = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
process.exit(res.status ?? 1);
