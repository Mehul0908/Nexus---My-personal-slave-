import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getLogger } from "../utils/logger.js";

export async function showWindowsToast(dataDir: string, title: string, body: string): Promise<void> {
  const payloadPath = path.join(dataDir, "toast-payload.json");
  const safeTitle = title.slice(0, 80);
  const safeBody = body.slice(0, 240);
  fs.writeFileSync(payloadPath, JSON.stringify({ title: safeTitle, body: safeBody }), "utf8");

  const script = `
$payload = Get-Content -Raw -Path '${payloadPath.replace(/'/g, "''")}' | ConvertFrom-Json
$title = [string]$payload.title
$body = [string]$payload.body
$shown = $false
try {
  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
  [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
  $xml = @"
<toast>
  <visual>
    <binding template='ToastGeneric'>
      <text>$([System.Security.SecurityElement]::Escape($title))</text>
      <text>$([System.Security.SecurityElement]::Escape($body))</text>
    </binding>
  </visual>
</toast>
"@
  $doc = New-Object Windows.Data.Xml.Dom.XmlDocument
  $doc.LoadXml($xml)
  $toast = [Windows.UI.Notifications.ToastNotification]::new($doc)
  $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
  $shown = $true
} catch {
  $shown = $false
}
if (-not $shown) {
  Add-Type -AssemblyName System.Windows.Forms
  $notify = New-Object System.Windows.Forms.NotifyIcon
  $notify.Icon = [System.Drawing.SystemIcons]::Information
  $notify.Visible = $true
  $notify.BalloonTipTitle = $title
  $notify.BalloonTipText = $body
  $notify.ShowBalloonTip(6000)
  Start-Sleep -Seconds 2
  $notify.Dispose()
}
`;

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true, stdio: "ignore" }
    );
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Toast process timed out"));
    }, 8000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Toast process exited with code ${code}`));
    });
  }).catch((error: unknown) => {
    getLogger().warn({ err: error }, "Windows toast notification failed");
  });
}
