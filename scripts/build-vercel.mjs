import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "site");
const outputDir = path.join(root, "public");

if (!fs.existsSync(sourceDir)) {
  throw new Error("Missing site/ directory for the Vercel static build.");
}

fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(outputDir, { recursive: true });

for (const name of fs.readdirSync(sourceDir)) {
  const from = path.join(sourceDir, name);
  const to = path.join(outputDir, name);
  fs.cpSync(from, to, { recursive: true });
}

const indexPath = path.join(outputDir, "index.html");
if (!fs.existsSync(indexPath)) {
  throw new Error("Vercel output is missing public/index.html.");
}

console.log("Wrote static NEXUS site to public/");
