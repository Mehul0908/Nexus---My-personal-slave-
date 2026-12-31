$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$taskName = "PersonalAutomationService"
$watchdog = Join-Path $PSScriptRoot "ensure-running.ps1"
$powershell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$runner = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$watchdog`""

if (-not (Test-Path $watchdog)) {
  throw "Missing watchdog script: $watchdog"
}

schtasks /Create /TN $taskName /SC MINUTE /MO 2 /RL LIMITED /F /TR $runner
if ($LASTEXITCODE -ne 0) {
  throw "Could not register the scheduled task. Re-run this script from PowerShell."
}

$action = New-ScheduledTaskAction -Execute $powershell -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$watchdog`"" -WorkingDirectory $projectRoot
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

try {
  Register-ScheduledTask -TaskName "$taskName-Logon" -Action $action -Trigger $logon -Settings $settings -Principal $principal -Force | Out-Null
} catch {
  schtasks /Create /TN "$taskName-Logon" /SC ONLOGON /RL LIMITED /F /TR $runner | Out-Null
}

function Enable-WatchdogOnBattery([string]$name) {
  $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  if (-not $task) {
    return
  }
  $task.Settings.DisallowStartIfOnBatteries = $false
  $task.Settings.StopIfGoingOnBatteries = $false
  $task.Settings.StartWhenAvailable = $true
  $task.Settings.ExecutionTimeLimit = "PT5M"
  Set-ScheduledTask -InputObject $task | Out-Null
}

Enable-WatchdogOnBattery $taskName
Enable-WatchdogOnBattery "$taskName-Logon"

Start-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Write-Host "Registered scheduled task '$taskName' to keep NEXUS running."
Write-Host "Watchdog started."
