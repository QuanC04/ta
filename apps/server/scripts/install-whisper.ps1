# Downloads whisper.cpp (CPU build for Windows x64) and an English model into apps/server/whisper/,
# used by "Tự khớp bằng Whisper" on the timing screen. Every file is checked against a pinned
# SHA-256 before it is used; files already present with the right hash are kept.
#   .\scripts\install-whisper.ps1               # base.en model (148 MB, recommended)
#   .\scripts\install-whisper.ps1 -Model tiny.en  # smaller and faster, hears less well
# With tiny.en, also set WHISPER_MODEL=whisper/ggml-tiny.en.bin in apps/server/.env.
param(
    [ValidateSet('base.en', 'tiny.en')]
    [string]$Model = 'base.en'
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # Invoke-WebRequest is much slower with the progress bar

$release = 'b5907' # whisper.cpp v1.9.6
$binary = @{
    Name   = 'whisper-bin-x64.zip'
    Url    = "https://github.com/ggml-org/whisper.cpp/releases/download/$release/whisper-bin-x64.zip"
    Sha256 = 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b'
}
$models = @{
    'base.en' = @{ Name = 'ggml-base.en.bin'; Sha256 = 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002' }
    'tiny.en' = @{ Name = 'ggml-tiny.en.bin'; Sha256 = '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f' }
}
$modelFile = $models[$Model]
$modelFile.Url = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$($modelFile.Name)"

$target = Join-Path (Split-Path -Parent $PSScriptRoot) 'whisper'
New-Item -ItemType Directory -Force $target | Out-Null

function Test-Sha256([string]$Path, [string]$Expected) {
    (Test-Path $Path) -and ((Get-FileHash $Path -Algorithm SHA256).Hash.ToLower() -eq $Expected)
}

function Get-Verified($File) {
    $path = Join-Path $target $File.Name
    if (Test-Sha256 $path $File.Sha256) {
        Write-Host "$($File.Name): already downloaded"
        return $path
    }
    Write-Host "Downloading $($File.Name)..."
    Invoke-WebRequest -UseBasicParsing -Uri $File.Url -OutFile $path
    if (-not (Test-Sha256 $path $File.Sha256)) {
        Remove-Item -Force $path
        throw "$($File.Name): SHA-256 does not match, the file was deleted"
    }
    return $path
}

# The CLI and the DLLs it loads; ggml picks the ggml-cpu-*.dll that suits this CPU at run time.
$zip = Get-Verified $binary
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($entry in $archive.Entries) {
        if ($entry.Name -match '^(whisper-cli\.exe|whisper\.dll|ggml\.dll|ggml-base\.dll|ggml-cpu-[a-z0-9]+\.dll)$') {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $target $entry.Name), $true)
        }
    }
} finally {
    $archive.Dispose()
}

Get-Verified $modelFile | Out-Null

# whisper-cli prints its help on stderr, which 'Stop' would turn into an error.
$ErrorActionPreference = 'Continue'
& (Join-Path $target 'whisper-cli.exe') --help 2>&1 | Out-Null
$exitCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($exitCode -ne 0) { throw "whisper-cli.exe does not start (exit code $exitCode)" }
Write-Output "Whisper is ready: $target (model $Model). Restart the backend if it was already running."
