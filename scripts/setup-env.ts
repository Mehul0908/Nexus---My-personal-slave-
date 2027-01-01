import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const examplePath = path.join(root, ".env.example");
const envPath = path.join(root, ".env");

function upsert(contents: string, key: string, value: string): string {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");
  if (pattern.test(contents)) {
    return contents.replace(pattern, line);
  }
  return `${contents.trimEnd()}\n${line}\n`;
}

function currentValue(contents: string, key: string): string {
  return contents.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1]?.trim() ?? "";
}

if (!fs.existsSync(examplePath)) {
  throw new Error(".env.example is missing");
}

let contents = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : fs.readFileSync(examplePath, "utf8");

if (!currentValue(contents, "TOKEN_ENCRYPTION_KEY")) {
  contents = upsert(contents, "TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("hex"));
}
if (!currentValue(contents, "INTERNAL_API_TOKEN")) {
  contents = upsert(contents, "INTERNAL_API_TOKEN", randomBytes(24).toString("hex"));
}
if (!currentValue(contents, "DASHBOARD_PIN")) {
  contents = upsert(contents, "DASHBOARD_PIN", String(10000000 + (randomBytes(4).readUInt32BE(0) % 90000000)));
}
if (!/^LOCAL_API_PORT=/m.test(contents)) {
  contents = upsert(contents, "LOCAL_API_PORT", "8787");
}
if (!/^DASHBOARD_LAN_ACCESS=/m.test(contents)) {
  contents = upsert(contents, "DASHBOARD_LAN_ACCESS", "false");
}

fs.writeFileSync(envPath, contents.endsWith("\n") ? contents : `${contents}\n`, { encoding: "utf8" });
console.log(`Wrote ${envPath}`);
console.log("TOKEN_ENCRYPTION_KEY and INTERNAL_API_TOKEN are set.");
console.log("Next: add GROQ_API_KEY, GOOGLE_CLIENT_ID, and GOOGLE_CLIENT_SECRET to .env");
