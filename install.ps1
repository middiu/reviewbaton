#Requires -Version 5.1
param(
  [switch]$Uninstall,
  [switch]$Purge
)

$ErrorActionPreference = 'Stop'

$HomeDir = if ($env:REVIEWBATON_HOME) { $env:REVIEWBATON_HOME } else { Join-Path $env:USERPROFILE '.reviewbaton' }
$ReleaseBase = if ($env:REVIEWBATON_RELEASE_BASE) { $env:REVIEWBATON_RELEASE_BASE } else { 'https://github.com/middiu/reviewbaton/releases/latest/download' }
$RawBase = if ($env:REVIEWBATON_RAW_BASE) { $env:REVIEWBATON_RAW_BASE } else { 'https://raw.githubusercontent.com/middiu/reviewbaton/main' }
$Version = $env:REVIEWBATON_VERSION

function Get-ArchKey {
  $arch = $env:PROCESSOR_ARCHITECTURE
  if ($env:PROCESSOR_ARCHITEW6432) { $arch = $env:PROCESSOR_ARCHITEW6432 }
  if ($arch -eq 'ARM64') { return 'arm64' }
  return 'x64'
}

function Ensure-Node {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { throw 'reviewbaton install: Node 22+ is required.' }
  $major = [int](& node -p "process.versions.node.split('.')[0]")
  if ($major -lt 22) { throw "reviewbaton install: Node 22+ is required (found $(& node -v))." }
}

function Add-UserPath([string]$Dir) {
  $current = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not $current) { $current = '' }
  $parts = $current.Split(';', [System.StringSplitOptions]::RemoveEmptyEntries)
  if ($parts -contains $Dir) { return $false }
  $next = if ($current.Trim()) { "$current;$Dir" } else { $Dir }
  [Environment]::SetEnvironmentVariable('Path', $next, 'User')
  return $true
}

if ($Uninstall) {
  $bin = Join-Path $HomeDir 'bin'
  if (Test-Path $bin) { Remove-Item -Recurse -Force $bin }
  $versions = Join-Path $HomeDir 'versions'
  if (Test-Path $versions) { Remove-Item -Recurse -Force $versions }
  if ($Purge -and (Test-Path $HomeDir)) { Remove-Item -Recurse -Force $HomeDir }
  Write-Output 'Uninstalled reviewbaton.'
  return
}

Ensure-Node
$archKey = Get-ArchKey
$assetKey = "win32-$archKey"
New-Item -ItemType Directory -Force -Path (Join-Path $HomeDir 'bin') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $HomeDir 'prompts') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $HomeDir 'versions') | Out-Null

$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("reviewbaton-" + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

try {
  $installed = $null
  try {
    $manifestPath = Join-Path $tmp 'latest.json'
    Invoke-WebRequest -UseBasicParsing -Uri "$ReleaseBase/latest.json" -OutFile $manifestPath
    $manifest = Get-Content -Raw $manifestPath | ConvertFrom-Json
    if (-not $Version) { $Version = $manifest.version }
    $asset = $manifest.assets.$assetKey
    if (-not $asset) { throw "No release asset for $assetKey" }
    $zip = Join-Path $tmp 'reviewbaton.zip'
    Invoke-WebRequest -UseBasicParsing -Uri $asset.url -OutFile $zip
    $hash = (Get-FileHash -Algorithm SHA256 -Path $zip).Hash.ToLowerInvariant()
    if ($hash -ne $asset.sha256.ToLowerInvariant()) { throw 'checksum mismatch' }
    $dest = Join-Path $HomeDir "versions\$Version"
    if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Expand-Archive -Force -Path $zip -DestinationPath $dest
    $installed = $Version
  } catch {
    Write-Warning "No published release found; building from source. $($_.Exception.Message)"
    $srcZip = Join-Path $tmp 'src.zip'
    Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/middiu/reviewbaton/archive/refs/heads/main.zip' -OutFile $srcZip
    $srcDir = Join-Path $tmp 'src'
    Expand-Archive -Force -Path $srcZip -DestinationPath $srcDir
    $unpacked = Get-ChildItem $srcDir | Select-Object -First 1
    Push-Location $unpacked.FullName
    try {
      npm ci
      npm run build
    } finally {
      Pop-Location
    }
    $installed = if ($Version) { $Version } else { '0.1.0-source' }
    $dest = Join-Path $HomeDir "versions\$installed"
    if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Copy-Item -Recurse (Join-Path $unpacked.FullName 'dist') (Join-Path $dest 'dist')
    Copy-Item -Recurse (Join-Path $unpacked.FullName 'prompts') (Join-Path $dest 'prompts')
    Copy-Item -Recurse (Join-Path $unpacked.FullName 'templates') (Join-Path $dest 'templates')
    Copy-Item (Join-Path $unpacked.FullName 'package.json') (Join-Path $dest 'package.json')
    $lockfile = Join-Path $unpacked.FullName 'package-lock.json'
    if (-not (Test-Path $lockfile)) { throw 'source archive is missing package-lock.json' }
    Copy-Item $lockfile (Join-Path $dest 'package-lock.json')
    Push-Location $dest
    try { npm ci --omit=dev } finally { Pop-Location }
  }

  $cli = Join-Path $HomeDir "versions\$installed\dist\cli.js"
  if (-not (Test-Path $cli)) {
    $found = Get-ChildItem -Path (Join-Path $HomeDir "versions\$installed") -Recurse -Filter cli.js | Select-Object -First 1
    if ($found) { $cli = $found.FullName }
  }
  if (-not (Test-Path $cli)) { throw 'dist/cli.js missing after install' }

  $launcher = Join-Path $HomeDir 'bin\reviewbaton.cmd'
  @"
@echo off
node "$cli" %*
"@ | Set-Content -Encoding ASCII -Path $launcher

  Set-Content -Path (Join-Path $HomeDir 'current') -Value $installed

  $promptSrc = Join-Path (Split-Path (Split-Path $cli -Parent) -Parent) 'prompts'
  foreach ($name in @('01-ask-the-developer-agent.md', '02-reviewer-prompt.md', '03-fix-handoff.md')) {
    $target = Join-Path $HomeDir "prompts\$name"
    if (-not (Test-Path $target)) {
      $from = Join-Path $promptSrc $name
      if (Test-Path $from) {
        Copy-Item $from $target
      } else {
        Invoke-WebRequest -UseBasicParsing -Uri "$RawBase/prompts/$name" -OutFile $target
      }
    }
  }

  $config = Join-Path $HomeDir 'config.json'
  if (-not (Test-Path $config)) {
    @'
{
  "maxIterations": 3,
  "until": "no-p0-p1",
  "handoff": "HANDOFF.md"
}
'@ | Set-Content -Encoding UTF8 -Path $config
  }

  $changed = Add-UserPath (Join-Path $HomeDir 'bin')
  Write-Output "Installed reviewbaton $installed"
  Write-Output "Launcher: $launcher"
  if ($changed) {
    Write-Output 'PATH was updated. Open a new PowerShell window before running reviewbaton.'
  }
} finally {
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
}
