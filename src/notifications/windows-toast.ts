import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getLogger } from "../utils/logger.js";

export async function showWindowsToast(dataDir: string, title: string, body: string): Promise<void> {
  const payloadPath = path.join(dataDir, "toast-payload.json");
  fs.writeFileSync(
    payloadPath,
    JSON.stringify({
      title: title.slice(0, 80),
      body: body.slice(0, 240)
    }),
    "utf8"
  );

  const script = `
$payload = Get-Content -Raw -Path '${payloadPath.replace(/'/g, "''")}' | ConvertFrom-Json
Add-Type -AssemblyName System.Windows.Forms
$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = [System.Drawing.SystemIcons]::Information
$notify.Visible = $true
$notify.BalloonTipTitle = [string]$payload.title
$notify.BalloonTipText = [string]$payload.body
$notify.ShowBalloonTip(8000)
Start-Sleep -Seconds 9
$notify.Dispose()
`;

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true }
    );
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Toast process exited with code ${code}`));
    });
  }).catch((error: unknown) => {
    getLogger().warn({ err: error }, "Windows toast notification failed");
  });
}
