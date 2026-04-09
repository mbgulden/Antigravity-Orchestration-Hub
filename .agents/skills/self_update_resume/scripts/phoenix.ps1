<#
.SYNOPSIS
    Phoenix Protocol: Trigger a seamless extension reload with conversation resume.
.DESCRIPTION
    This script decouples the "Reload & Resume" mechanism from the build/packaging pipeline.
    It handles:
      1. Optionally installing the latest VSIX globally into VS Code
      2. Writing a resume_intent.json so the new extension knows to resume the conversation
      3. Forcing a raw Native Backdoor reload of the VS Code window
    After the reload, the newly loaded extension picks up the resume_intent.json and injects
    a "continue" prompt into the active conversation via CDP/Websockets.
.PARAMETER CustomPrompt
    Optional custom resume prompt to inject after reload. If omitted, uses a default message.
#>
param(
    [string]$CustomPrompt = "",
    [string]$TargetConversation = "",
    [switch]$InstallLatestVsix
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix Protocol: Reload & Resume Core" -ForegroundColor Magenta
Write-Host "========================================`n" -ForegroundColor Magenta

# --- Step 1: Extract Version & Optionally Install Latest VSIX ---
Write-Host "[1/3] Reading extension version..." -ForegroundColor Yellow
$packageJson = Join-Path $Root "package.json"
if (-not (Test-Path $packageJson)) {
    throw "package.json not found at $Root. Are you in the right workspace?"
}
$currentVersion = (Get-Content $packageJson | ConvertFrom-Json).version
Write-Host "       Current loaded version: v$currentVersion" -ForegroundColor Gray

if ($InstallLatestVsix) {
    $latestVsix = Get-ChildItem -Path $Root -Filter "antigravity-orchestration-hub-*.vsix" | Sort-Object LastWriteTime -Descending | Select-Object -First 1

    if ($latestVsix) {
        Write-Host "       Installing VSIX: $($latestVsix.Name) via CLI..." -ForegroundColor Yellow
        cmd /c "antigravity --install-extension `"$($latestVsix.FullName)`" --force"
        Write-Host "       VSIX Installation complete." -ForegroundColor Green
    } else {
        Write-Host "       WARNING: No VSIX file found to install!" -ForegroundColor Red
    }
} else {
    Write-Host "       Skipping VSIX Installation (pure reload)." -ForegroundColor DarkGray
}

# --- Step 2: Write resume intent ---
Write-Host "[2/3] Writing resume intent..." -ForegroundColor Yellow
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

# --- Step 3: Force Cascading Reload ---
Write-Host "[3/3] Initiating Reload Sequence via Native WebSocket Event..." -ForegroundColor Yellow

powershell -ExecutionPolicy Bypass -File "$Root\.antigravity\trigger_reload.ps1"

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix dispatched! Awaiting reload..." -ForegroundColor Green
Write-Host "  Conversation will resume automatically." -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Magenta


