$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$taskName = "PersonalAutomationService"
$node = (Get-Command node).Source
$tsx = Join-Path $projectRoot "node_modules\tsx\dist\cli.mjs"
$entry = Join-Path $projectRoot "src\index.ts"

if (-not (Test-Path $tsx)) {
  throw "tsx is not installed. Run npm install in $projectRoot"
}

$action = New-ScheduledTaskAction -Execute $node -Argument "`"$tsx`" `"$entry`" start" -WorkingDirectory $projectRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

try {
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
  Write-Host "Registered scheduled task '$taskName' to start at logon."
  Write-Host "Start it now with: Start-ScheduledTask -TaskName $taskName"
} catch {
  Write-Host "Register-ScheduledTask failed: $($_.Exception.Message)"
  Write-Host "Trying schtasks fallback..."
  $runner = Join-Path $PSScriptRoot "run-service.cmd"
  schtasks /Create /TN $taskName /SC ONLOGON /RL LIMITED /F /TR $runner
  if ($LASTEXITCODE -ne 0) {
    throw "Could not register the scheduled task. Re-run this script from an elevated PowerShell if Windows denied access."
  }
  Write-Host "Registered scheduled task '$taskName' with schtasks."
}
