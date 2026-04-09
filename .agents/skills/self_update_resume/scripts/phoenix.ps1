<#
.SYNOPSIS
    Phoenix Protocol: Build, install, and trigger a seamless self-update with conversation resume.
.DESCRIPTION
    This script handles the full self-update pipeline:
      1. Bumps the patch version
      2. Builds production esbuild + dashboard
      3. Packages the VSIX
      4. Writes a resume_intent.json so the new extension knows to resume the conversation
      5. Installs the new VSIX
      6. Creates a phoenix_trigger file that tells the running extension to reload
    After the reload, the new extension picks up the resume_intent.json and injects
    a "continue" prompt into the active conversation via CDP.
.PARAMETER SkipVersionBump
    If set, skips the npm version patch step.
.PARAMETER SkipGit
    If set, skips the git commit and push steps.
.PARAMETER CustomPrompt
    Optional custom resume prompt to inject after reload.
#>
param(
    [switch]$SkipVersionBump,
    [switch]$SkipGit,
    [string]$CustomPrompt = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix Protocol: Self-Update & Resume" -ForegroundColor Magenta
Write-Host "========================================`n" -ForegroundColor Magenta

# Helper: run a git command without PowerShell treating stderr warnings as errors
function Invoke-Git {
    param([string[]]$Arguments)
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & git @Arguments 2>&1 | Where-Object { $_ -notmatch "^warning:" } | Out-Null
    } finally {
        $ErrorActionPreference = $prev
    }
}

# --- Step 1: Validate ---
Write-Host "[1/8] Validating prerequisites..." -ForegroundColor Yellow
$packageJson = Join-Path $Root "package.json"
if (-not (Test-Path $packageJson)) {
    throw "package.json not found at $Root. Are you in the right workspace?"
}
$currentVersion = (Get-Content $packageJson | ConvertFrom-Json).version
Write-Host "       Current version: v$currentVersion" -ForegroundColor Gray

# --- Step 2: Stage dirty files ---
if (-not $SkipVersionBump) {
    Write-Host "[2/8] Staging working tree..." -ForegroundColor Yellow
    Push-Location $Root
    try {
        Invoke-Git "add", "-A"
        $status = git status --porcelain 2>$null
        if ($status) {
            Invoke-Git "commit", "-m", "chore: stage before Phoenix rebuild"
            Write-Host "       Staged and committed." -ForegroundColor Gray
        }
        Write-Host "[3/8] Bumping patch version..." -ForegroundColor Yellow
        $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
        npm run version:patch 2>&1 | Out-Null
        $ErrorActionPreference = $prev
        $newVersion = (Get-Content $packageJson | ConvertFrom-Json).version
        Write-Host "       Bumped: v$currentVersion -> v$newVersion" -ForegroundColor Green
    } finally { Pop-Location }
} else {
    Write-Host "[2/8] Skipping staging." -ForegroundColor DarkGray
    Write-Host "[3/8] Skipping version bump." -ForegroundColor DarkGray
    $newVersion = $currentVersion
}

# --- Step 3: Dashboard build ---
Write-Host "[4/8] Building dashboard..." -ForegroundColor Yellow
Push-Location $Root
try {
    $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    npm run dashboard:build 2>&1 | Out-Null
    $ErrorActionPreference = $prev
    Write-Host "       Dashboard built." -ForegroundColor Green
} finally { Pop-Location }

# --- Step 4: Production esbuild ---
Write-Host "[5/8] Running production esbuild..." -ForegroundColor Yellow
Push-Location $Root
try {
    $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    node esbuild.config.mjs --production 2>&1 | Out-Null
    $ErrorActionPreference = $prev
    if ($LASTEXITCODE -ne 0) { throw "esbuild failed with exit code $LASTEXITCODE" }
    Write-Host "       esbuild completed." -ForegroundColor Green
} finally { Pop-Location }

# --- Step 5: Package VSIX ---
Write-Host "[6/8] Packaging VSIX..." -ForegroundColor Yellow
$vsixName = "antigravity-orchestration-hub-$newVersion.vsix"
$vsixPath = Join-Path $Root $vsixName
if (Test-Path $vsixPath) { Remove-Item $vsixPath -Force }

Push-Location $Root
try {
    cmd /c "echo y | npx @vscode/vsce package --no-dependencies --skip-license"
    if ($LASTEXITCODE -ne 0) { throw "vsce package failed" }
    if (-not (Test-Path $vsixPath)) { throw "VSIX not found: $vsixPath" }
    $sizeMB = [math]::Round((Get-Item $vsixPath).Length / 1MB, 2)
    Write-Host "       Packaged: $vsixName ($sizeMB MB)" -ForegroundColor Green
} finally { Pop-Location }

# --- Step 6: Write resume intent ---
Write-Host "[7/8] Writing resume intent & installing VSIX..." -ForegroundColor Yellow
$antigravityDir = Join-Path $Root ".antigravity"
if (-not (Test-Path $antigravityDir)) { New-Item -Path $antigravityDir -ItemType Directory | Out-Null }

$defaultPrompt = "Continue. I just updated the extension to version $newVersion. The Phoenix Protocol has seamlessly reloaded the window. Please pick up exactly where we left off."
$resumePrompt = if ($CustomPrompt) { $CustomPrompt } else { $defaultPrompt }

$intent = @{
    version = $newVersion
    timestamp = (Get-Date).ToUniversalTime().ToString("o")
    prompt = $resumePrompt
} | ConvertTo-Json -Depth 3

$intentPath = Join-Path $antigravityDir "resume_intent.json"
Set-Content -Path $intentPath -Value $intent -Encoding UTF8
Write-Host "       resume_intent.json written." -ForegroundColor Gray

# Install the VSIX
code --install-extension $vsixPath --force 2>&1 | Out-Null
Write-Host "       VSIX installed." -ForegroundColor Green

# --- Step 7: Git commit (optional) ---
if (-not $SkipGit) {
    Push-Location $Root
    try {
        Invoke-Git "add", "-A"
        Invoke-Git "commit", "-m", "build: Phoenix v$newVersion"
        $branch = git rev-parse --abbrev-ref HEAD 2>$null
        Invoke-Git "push", "origin", $branch
        Write-Host "       Pushed to origin/$branch" -ForegroundColor Green
    } finally { Pop-Location }
}

# --- Step 8: Create trigger file & Force CDP Reload ---
Write-Host "[8/8] Triggering reload..." -ForegroundColor Yellow
$triggerPath = Join-Path $antigravityDir "phoenix_trigger"
Set-Content -Path $triggerPath -Value "reload" -Encoding UTF8
Write-Host "       Trigger file created. Forcing CDP reload..." -ForegroundColor Magenta

# Use raw CDP injection to guarantee reload regardless of watcher state
node .antigravity/reload.js 2>&1 | Out-Null

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  Phoenix dispatched! Awaiting reload..." -ForegroundColor Green
Write-Host "  v$newVersion will resume via CDP." -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Magenta
