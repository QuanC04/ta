# Builds the production backend into dist-prod and restarts the running copy.
# Builds into a separate folder so it never touches dist/, which `nest start --watch` uses.
$ErrorActionPreference = 'Stop'

$backend = Split-Path -Parent $PSScriptRoot
Set-Location $backend

pnpm install
if ($LASTEXITCODE -ne 0) { throw 'pnpm install failed' }

$next = Join-Path $backend 'dist-prod.next'
if (Test-Path $next) { Remove-Item -Recurse -Force $next }
npx tsc -p tsconfig.build.json --outDir dist-prod.next --incremental false
if ($LASTEXITCODE -ne 0) { throw 'Build failed: the running backend was not changed' }

# With R2 set up in .env, MP3s still only on this machine go to the bucket before the new build
# starts playing from it. Skips files already there; does nothing without R2.
node (Join-Path $next 'modules\tracks\copy-audio-to-r2.js')
if ($LASTEXITCODE -ne 0) { throw 'Copying MP3s to R2 failed: the running backend was not changed' }

# Swap in the new build, then restart: start.ps1 picks it up within seconds.
& (Join-Path $PSScriptRoot 'stop-server.ps1')
$current = Join-Path $backend 'dist-prod'
if (Test-Path $current) { Remove-Item -Recurse -Force $current }
# Windows (antivirus, indexer) can hold the fresh folder for a moment: retry before giving up.
for ($attempt = 1; ; $attempt++) {
    try {
        Rename-Item $next 'dist-prod'
        break
    } catch {
        if ($attempt -ge 10) { throw "Could not rename dist-prod.next to dist-prod: rename it by hand. $_" }
        Start-Sleep -Seconds 1
    }
}
Write-Output 'Built dist-prod. If the "TA Backend" task is running, the backend restarts in about 10 seconds.'
