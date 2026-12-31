import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const uiDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "ui");

function readUi(name: string): string {
  return fs.readFileSync(path.join(uiDir, name), "utf8");
}

export const DASHBOARD_HTML = readUi("index.html")
  .replace("/*__CSS__*/", readUi("nexus.css"))
  .replace("/*__JS__*/", readUi("nexus.js"));
