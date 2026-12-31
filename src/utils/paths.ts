import path from "node:path";
import { fileURLToPath } from "node:url";

const thisFile = fileURLToPath(import.meta.url);
const srcDir = path.resolve(path.dirname(thisFile), "..");

export const PROJECT_ROOT = path.resolve(srcDir, "..");

export function resolveFromRoot(...segments: string[]): string {
  return path.resolve(PROJECT_ROOT, ...segments);
}
