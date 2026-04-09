<#
.SYNOPSIS
    Phoenix Protocol: Trigger a seamless extension reload with conversation resume.
.DESCRIPTION
    This script decouples the "Reload & Resume" mechanism from the build/packaging pipeline.
    It handles:
      1. Writing a resume_intent.json so the new extension knows to resume the conversation
      2. Forcing a raw CDP reload of the VS Code window
    After the reload, the newly loaded extension picks up the resume_intent.json and injects
    a "continue" prompt into the active conversation via CDP.
.PARAMETER CustomPrompt
    Optional custom resume prompt to inject after reload. If omitted, uses a default message.
#>
param(
    [string]$CustomPrompt = "",
    [string]$TargetConversation = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix Protocol: Reload & Resume Core" -ForegroundColor Magenta
Write-Host "========================================`n" -ForegroundColor Magenta

# --- Step 1: Validate ---
Write-Host "[1/3] Reading extension version..." -ForegroundColor Yellow
$packageJson = Join-Path $Root "package.json"
if (-not (Test-Path $packageJson)) {
    throw "package.json not found at $Root. Are you in the right workspace?"
}
$currentVersion = (Get-Content $packageJson | ConvertFrom-Json).version
Write-Host "       Current loaded version: v$currentVersion" -ForegroundColor Gray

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

# --- Step 3: Create trigger file & Force Cascading Reload ---
Write-Host "[3/3] Initiating Multi-Tier Cascading Reload Sequence..." -ForegroundColor Yellow

powershell -ExecutionPolicy Bypass -File "$Root\.antigravity\trigger_reload.ps1"

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix dispatched! Awaiting reload..." -ForegroundColor Green
Write-Host "  Conversation will resume via CDP." -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Magenta
