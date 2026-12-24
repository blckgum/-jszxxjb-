# Windows PowerShell 5.1+. Run from start-web.cmd.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root 'runtime'
$archive = Join-Path $root 'runtime.zip'
$expected = '4daf1cd3bd6bd52b52817d37cb714b0afed54574ee909492064732a2fcee8967'
if (Test-Path -LiteralPath (Join-Path $target 'python.exe') -PathType Leaf) { exit 0 }
if (Test-Path -LiteralPath $target) {
    throw 'Incomplete runtime folder. Rename it and retry.'
}
$temp = Join-Path $root ('.hly-install-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($temp) | Out-Null
try {
    if (!(Test-Path -LiteralPath $archive -PathType Leaf)) {
        $url = $env:HLY_RUNTIME_URL
        if (!$url) {
            $url = 'https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Runtime-win64-py312.zip'
        }
        if ($url -notmatch '^https?://') { throw 'Expected an HTTP(S) runtime URL.' }
        $archive = Join-Path $temp 'download.zip'
        try {
            # Prefer the system proxy configured for Windows PowerShell.
            Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing -TimeoutSec 90
        } catch {
            if (!(Get-Command curl.exe -CommandType Application -ErrorAction SilentlyContinue)) { throw }
            & curl.exe -q -fL --connect-timeout 8 --max-time 120 -o $archive -- $url
            if ($LASTEXITCODE -ne 0) { throw 'Runtime download failed.' }
        }
    }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $expected) {
        throw 'Unexpected runtime SHA256. Use the official v1.4 runtime zip.'
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $stage = Join-Path $temp 'stage'
    [IO.Compression.ZipFile]::ExtractToDirectory($archive, $stage)
    if (!(Test-Path -LiteralPath (Join-Path $stage 'python.exe') -PathType Leaf)) {
        throw 'Missing python.exe.'
    }
    [IO.Directory]::Move($stage, $target)
} finally {
    Remove-Item -LiteralPath $temp -Recurse -Force
}
