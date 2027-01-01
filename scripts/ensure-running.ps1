$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$desiredFile = Join-Path $projectRoot "data\service.desired"
$lockFile = Join-Path $projectRoot "data\watchdog.lock"
$tsx = Join-Path $projectRoot "node_modules\tsx\dist\cli.mjs"
$logDir = Join-Path $projectRoot "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $projectRoot "data") | Out-Null
$watchLog = Join-Path $logDir "watchdog.log"

function Write-WatchLog([string]$message) {
  $line = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
  Add-Content -Path $watchLog -Value $line
}

function Get-NodePath {
  $candidates = @(
    $(try { (Get-Command node -ErrorAction Stop).Source } catch { $null }),
    (Join-Path $env:ProgramFiles "nodejs\node.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "nodejs\node.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe")
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path $candidate)) {
      return $candidate
    }
  }
  throw "node.exe not found. Install Node.js and try again."
}

function Test-LocalUrl([string]$url) {
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Start-NexusProcess([string]$command) {
  if (-not (Test-Path $tsx)) {
    throw "tsx is not installed. Run npm install in $projectRoot"
  }
  $node = Get-NodePath
  Start-Process -FilePath $node -ArgumentList @($tsx, "src\index.ts", $command) -WorkingDirectory $projectRoot -WindowStyle Hidden | Out-Null
}

$lockStream = $null
try {
  $lockStream = [System.IO.File]::Open($lockFile, "OpenOrCreate", "ReadWrite", "None")
} catch {
  Write-WatchLog "Another watchdog run is already in progress."
  exit 0
}

try {
  $desired = "running"
  if (Test-Path $desiredFile) {
    $desired = (Get-Content $desiredFile -Raw).Trim().ToLowerInvariant()
  }

  if (-not (Test-LocalUrl "http://127.0.0.1:8786/")) {
    Write-WatchLog "Control page was down. Starting it."
    Start-NexusProcess "control"
    $controlReady = $false
    for ($i = 0; $i -lt 20; $i++) {
      Start-Sleep -Seconds 1
      if (Test-LocalUrl "http://127.0.0.1:8786/") {
        $controlReady = $true
        break
      }
    }
    if (-not $controlReady) {
      Write-WatchLog "Control page did not come back yet."
    }
  }

  if ($desired -eq "stopped") {
    Write-WatchLog "Skip dashboard restart because service was stopped on purpose."
    exit 0
  }

  if (-not (Test-LocalUrl "http://127.0.0.1:8787/")) {
    Write-WatchLog "Dashboard was down. Starting service."
    Start-NexusProcess "start"
    $ready = $false
    for ($i = 0; $i -lt 25; $i++) {
      Start-Sleep -Seconds 1
      if (Test-LocalUrl "http://127.0.0.1:8787/") {
        $ready = $true
        break
      }
    }
    if ($ready) {
      Write-WatchLog "Service is running again."
    } else {
      Write-WatchLog "Service did not come back yet."
      exit 1
    }
  }

  $cloudflared = Join-Path $projectRoot "tools\cloudflared.exe"
  $tunnelLog = Join-Path $logDir "tunnel.log"
  $publicUrlFile = Join-Path $projectRoot "data\public-dashboard-url.txt"
  $tunnelRunning = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
  if ((Test-Path $cloudflared) -and -not $tunnelRunning) {
    Write-WatchLog "Internet tunnel was down. Starting it."
    if (Test-Path $tunnelLog) {
      Remove-Item $tunnelLog -Force
    }
    Start-Process -FilePath $cloudflared -ArgumentList @("tunnel", "--url", "http://127.0.0.1:8787", "--no-autoupdate") -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardError $tunnelLog | Out-Null
  }
  for ($i = 0; $i -lt 20; $i++) {
    if (Test-Path $tunnelLog) {
      try {
        $logText = [System.IO.File]::ReadAllText($tunnelLog)
        $found = [regex]::Match($logText, "https://[a-z0-9-]+\.trycloudflare\.com")
        if ($found.Success) {
          Set-Content -Path $publicUrlFile -Value $found.Value -Encoding ascii
          break
        }
      } catch {
        # cloudflared may still be writing the log
      }
    }
    Start-Sleep -Seconds 1
  }
} finally {
  if ($lockStream) {
    $lockStream.Close()
    $lockStream.Dispose()
  }
}
