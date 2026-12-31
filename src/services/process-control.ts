import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AppConfig } from "../config/index.js";

export function servicePidPath(config: AppConfig): string {
  return path.join(config.dataDir, "service.pid");
}

export function writeServicePid(config: AppConfig): void {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(servicePidPath(config), String(process.pid), "utf8");
}

export function clearServicePid(config: AppConfig): void {
  const file = servicePidPath(config);
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

export function readServicePid(config: AppConfig): number | null {
  const file = servicePidPath(config);
  if (!fs.existsSync(file)) {
    return null;
  }
  const pid = Number(fs.readFileSync(file, "utf8").trim());
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

export function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function isDashboardUp(config: AppConfig): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${config.localApi.port}/`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

export async function startAutomationService(config: AppConfig): Promise<{ started: boolean; alreadyRunning: boolean }> {
  if (await isDashboardUp(config)) {
    return { started: false, alreadyRunning: true };
  }
  const child = spawn("npx.cmd", ["tsx", "src/index.ts", "start"], {
    cwd: config.projectRoot,
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (await isDashboardUp(config)) {
      return { started: true, alreadyRunning: false };
    }
  }
  throw new Error("Service start nahi hui. Thodi der baad dubara try karo.");
}

export async function stopAutomationService(config: AppConfig): Promise<{ stopped: boolean }> {
  const pid = readServicePid(config);
  if (pid && isPidAlive(pid) && pid !== process.pid) {
    process.kill(pid);
    clearServicePid(config);
    try {
      const { markServiceStopped } = await import("./runtime-status.js");
      markServiceStopped();
    } catch {
      // Control process may not have the dashboard runtime state.
    }
    return { stopped: true };
  }
  if (await isDashboardUp(config)) {
    throw new Error("Service process nahi mili. Dashboard band karke dubara Start dabao.");
  }
  clearServicePid(config);
  return { stopped: false };
}
