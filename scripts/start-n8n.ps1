$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $projectRoot "docker-compose.yml"

function Test-DockerReady {
  try {
    docker info 1>$null 2>$null
    return $LASTEXITCODE -eq 0
  } catch {
    return $false
  }
}

if (-not (Test-DockerReady)) {
  $dockerDesktop = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
  if (Test-Path $dockerDesktop) {
    Write-Host "Starting Docker Desktop..."
    Start-Process $dockerDesktop
    $deadline = (Get-Date).AddMinutes(3)
    while ((Get-Date) -lt $deadline -and -not (Test-DockerReady)) {
      Start-Sleep -Seconds 5
    }
  }
}

if (Test-DockerReady) {
  Write-Host "Starting n8n Community Edition on http://127.0.0.1:5678"
  docker compose -f $compose up -d
  exit $LASTEXITCODE
}

Write-Host "Docker is not available. Falling back to n8n 2.x via npx (localhost only)."
$env:N8N_HOST = "127.0.0.1"
$env:N8N_PORT = "5678"
$env:N8N_LISTEN_ADDRESS = "127.0.0.1"
$env:N8N_PROTOCOL = "http"
npx --yes n8n@2.50.23
