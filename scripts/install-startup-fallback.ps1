$ErrorActionPreference = "Stop"
$startupDir = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startupDir "PersonalAutomationService.lnk"
$runner = Join-Path $PSScriptRoot "run-control.cmd"

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $runner
$shortcut.WorkingDirectory = Split-Path -Parent $PSScriptRoot
$shortcut.WindowStyle = 7
$shortcut.Description = "Start the local automation control page at logon"
$shortcut.Save()

Write-Host "Created Startup shortcut: $shortcutPath"
