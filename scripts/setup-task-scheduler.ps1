$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$taskName = "PersonalAutomationService"
$watchdog = Join-Path $PSScriptRoot "ensure-running.ps1"
$hiddenLauncher = Join-Path $PSScriptRoot "ensure-running-hidden.vbs"
$wscript = Join-Path $env:SystemRoot "System32\wscript.exe"
$runner = "`"$wscript`" //B //Nologo `"$hiddenLauncher`""

if (-not (Test-Path $watchdog)) {
  throw "Missing watchdog script: $watchdog"
}
if (-not (Test-Path $hiddenLauncher)) {
  throw "Missing hidden launcher: $hiddenLauncher"
}

schtasks /Create /TN $taskName /SC MINUTE /MO 2 /RL LIMITED /F /TR $runner
if ($LASTEXITCODE -ne 0) {
  throw "Could not register the scheduled task. Re-run this script from PowerShell."
}

$action = New-ScheduledTaskAction -Execute $wscript -Argument "//B //Nologo `"$hiddenLauncher`"" -WorkingDirectory $projectRoot
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -Hidden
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
  $task.Settings.Hidden = $true
  Set-ScheduledTask -InputObject $task | Out-Null
}

Enable-WatchdogOnBattery $taskName
Enable-WatchdogOnBattery "$taskName-Logon"

Start-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Write-Host "Registered scheduled task '$taskName' to keep NEXUS running without opening a window."
Write-Host "Watchdog started."
