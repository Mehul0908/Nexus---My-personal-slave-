$ErrorActionPreference = "Stop"
$startupDir = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startupDir "PersonalAutomationService.lnk"
$hiddenLauncher = Join-Path $PSScriptRoot "ensure-running-hidden.vbs"
$wscript = Join-Path $env:SystemRoot "System32\wscript.exe"

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $wscript
$shortcut.Arguments = "//B //Nologo `"$hiddenLauncher`""
$shortcut.WorkingDirectory = Split-Path -Parent $PSScriptRoot
$shortcut.WindowStyle = 7
$shortcut.Description = "Keep the local NEXUS automation service running after logon"
$shortcut.Save()

Write-Host "Created Startup shortcut: $shortcutPath"
