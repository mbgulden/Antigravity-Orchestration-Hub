<#
.SYNOPSIS
    Phoenix Protocol: Trigger a seamless extension reload with conversation resume.
.DESCRIPTION
    This script decouples the "Reload & Resume" mechanism from the build/packaging pipeline.
    It handles:
      1. Building and Packaging the VSIX (via Auto-Packager)
      2. Installing the new VSIX globally into VS Code
      3. Writing a resume_intent.json so the new extension knows to resume the conversation
      4. Forcing a raw Native Backdoor reload of the VS Code window
    After the reload, the newly loaded extension picks up the resume_intent.json and injects
    a "continue" prompt into the active conversation via CDP/Websockets.
.PARAMETER CustomPrompt
    Optional custom resume prompt to inject after reload. If omitted, uses a default message.
#>
param(
    [string]$CustomPrompt = "",
    [string]$TargetConversation = "",
    [switch]$SkipPackage
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix Protocol: Reload & Resume Core" -ForegroundColor Magenta
Write-Host "========================================`n" -ForegroundColor Magenta

# --- Step 1: Package VSIX ---
if (-not $SkipPackage) {
    Write-Host "[1/4] Running Auto-Packager..." -ForegroundColor Yellow
    $packagerScript = Join-Path $Root ".agents\skills\auto_packager\scripts\package.ps1"
    powershell -ExecutionPolicy Bypass -File $packagerScript -SkipGit
} else {
    Write-Host "[1/4] Skipping VSIX package generation." -ForegroundColor DarkGray
}

# --- Step 2: Extract Version & Install Latest VSIX ---
Write-Host "[2/4] Reading extension version and Installing..." -ForegroundColor Yellow
$packageJson = Join-Path $Root "package.json"
if (-not (Test-Path $packageJson)) {
    throw "package.json not found at $Root. Are you in the right workspace?"
}
$currentVersion = (Get-Content $packageJson | ConvertFrom-Json).version
Write-Host "       Current loaded version: v$currentVersion" -ForegroundColor Gray

$latestVsix = Get-ChildItem -Path $Root -Filter "antigravity-orchestration-hub-*.vsix" | Sort-Object LastWriteTime -Descending | Select-Object -First 1

if ($latestVsix) {
    Write-Host "       Installing VSIX: $($latestVsix.Name) via CLI..." -ForegroundColor Yellow
    cmd /c "code --install-extension `"$($latestVsix.FullName)`" --force"
    Write-Host "       VSIX Installation complete." -ForegroundColor Green
} else {
    Write-Host "       WARNING: No VSIX file found to install!" -ForegroundColor Red
}

# --- Step 3: Write resume intent ---
Write-Host "[3/4] Writing resume intent..." -ForegroundColor Yellow
$antigravityDir = Join-Path $Root ".antigravity"
if (-not (Test-Path $antigravityDir)) { New-Item -Path $antigravityDir -ItemType Directory | Out-Null }

$defaultPrompt = "Continue. The Phoenix Protocol has seamlessly reloaded the window. Please pick up exactly where we left off."
$resumePrompt = if ($CustomPrompt) { $CustomPrompt } else { $defaultPrompt }

$intent = @{
    version = $currentVersion
    timestamp = (Get-Date).ToUniversalTime().ToString("o")
    prompt = $resumePrompt
    targetConversation = $TargetConversation
} | ConvertTo-Json -Depth 3

$intentPath = Join-Path $antigravityDir "resume_intent.json"
Set-Content -Path $intentPath -Value $intent -Encoding UTF8
Write-Host "       resume_intent.json written successfully." -ForegroundColor Green

# --- Step 4: Create trigger file & Force Cascading Reload ---
Write-Host "[4/4] Initiating Multi-Tier Cascading Reload Sequence..." -ForegroundColor Yellow

powershell -ExecutionPolicy Bypass -File "$Root\.antigravity\trigger_reload.ps1"

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix dispatched! Awaiting reload..." -ForegroundColor Green
Write-Host "  Conversation will resume automatically." -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Magenta

