// tests/integration/*.test.mjs সব চালায়। MONGODB_URI_TEST না থাকলে প্রতিটা টেস্ট নিজে স্কিপ হয়।
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = new URL("./integration/", import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".test.mjs"))
  .sort()
  .map((f) => fileURLToPath(new URL(f, dir)));
const res = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
process.exit(res.status ?? 1);
