# Runs the production backend (dist-prod) and starts it again whenever it exits.
# Started at sign-in by the "TA Backend" scheduled task (see install-autostart.ps1).
$ErrorActionPreference = 'Stop'

$backend = Split-Path -Parent $PSScriptRoot
Set-Location $backend

$logDir = Join-Path $backend 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$supervisorLog = Join-Path $logDir 'supervisor.log'
$outLog = Join-Path $logDir 'backend.out.log'
$errLog = Join-Path $logDir 'backend.err.log'
$restartDelaySec = 10

function Write-Supervisor([string]$message) {
  Add-Content -Path $supervisorLog -Value "[$(Get-Date -Format s)] $message"
}

while ($true) {
  try {
    $node = (Get-Command node -ErrorAction Stop).Source
    if (-not (Test-Path (Join-Path $backend 'dist-prod\main.js'))) {
      throw 'dist-prod\main.js is missing: run scripts\update.ps1 first'
    }
    # Keep the previous run's output for one restart.
    foreach ($log in @($outLog, $errLog)) {
      if (Test-Path $log) { Move-Item -Force $log "$log.prev" }
    }
    Write-Supervisor 'starting backend'
    $process = Start-Process -FilePath $node -ArgumentList 'dist-prod\main.js' -WorkingDirectory $backend `
      -RedirectStandardOutput $outLog -RedirectStandardError $errLog -NoNewWindow -PassThru -Wait
    Write-Supervisor "backend exited with code $($process.ExitCode)"
  } catch {
    Write-Supervisor "error: $($_.Exception.Message)"
  }
  Start-Sleep -Seconds $restartDelaySec
}
