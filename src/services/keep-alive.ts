import fs from "node:fs";
import path from "node:path";
import type { AppConfig } from "../config/index.js";

export type DesiredServiceState = "running" | "stopped";

export function desiredStatePath(config: AppConfig): string {
  return path.join(config.dataDir, "service.desired");
}

export function readDesiredState(config: AppConfig): DesiredServiceState {
  const file = desiredStatePath(config);
  if (!fs.existsSync(file)) {
    return "running";
  }
  const value = fs.readFileSync(file, "utf8").trim().toLowerCase();
  return value === "stopped" ? "stopped" : "running";
}

export function writeDesiredState(config: AppConfig, state: DesiredServiceState): void {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(desiredStatePath(config), `${state}\n`, "utf8");
}
