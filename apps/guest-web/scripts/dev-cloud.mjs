// Runs the website with its API, database and file storage on this computer only. Nothing reaches Cloudflare.
// Usage: npm run dev:cloud, then open http://localhost:5174
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const bin = (pkg, name) => {
  const file = require.resolve(`${pkg}/package.json`);
  const { bin } = JSON.parse(fs.readFileSync(file, "utf8"));
  return path.join(path.dirname(file), typeof bin === "string" ? bin : bin[name]);
};
const wrangler = bin("wrangler", "wrangler");
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" };

const vars = path.join(app, ".dev.vars");
if (!fs.existsSync(vars)) {
  fs.writeFileSync(vars, 'LOCAL_DEV="1"\nR2_PUBLIC_URL="/api/local-files"\n');
  console.log("Created .dev.vars for this computer.");
}

// Safe to repeat: the schema only creates what is missing.
const db = spawnSync(process.execPath, [wrangler, "d1", "execute", "phodee-db", "--local", "--file=schema.sql"], { cwd: app, env, encoding: "utf8" });
if (db.status !== 0) {
  console.error(db.stdout, db.stderr);
  process.exit(1);
}

const children = [
  spawn(process.execPath, [wrangler, "pages", "dev", "public", "--ip", "127.0.0.1", "--port", "8788"], { cwd: app, env, stdio: ["ignore", "inherit", "inherit"] }),
  spawn(process.execPath, [bin("vite", "vite"), "--port", "5174", "--strictPort"], { cwd: app, env, stdio: ["ignore", "inherit", "inherit"] }),
];
const stop = (code) => {
  for (const c of children) c.kill();
  process.exit(code ?? 0);
};
for (const c of children) c.on("exit", stop);
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
