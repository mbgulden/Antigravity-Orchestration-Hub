<#
.SYNOPSIS
    Antigravity Auto-Packager: Builds, packages, and optionally commits a new VSIX.
.DESCRIPTION
    This script handles the full packaging pipeline for the Antigravity Orchestration Hub
    VS Code extension. It works around known quirks:
      - vsce prompts for license confirmation interactively (bypassed via --skip-license)
      - PowerShell treats git stderr warnings as terminating errors under $ErrorActionPreference=Stop
      - npm version patch fails if the git working tree is dirty
    The script is idempotent — safe to re-run if a previous attempt failed.
.PARAMETER SkipVersionBump
    If set, skips the npm version patch step (useful for re-packaging after a failed push).
.PARAMETER SkipGit
    If set, skips the git commit and push steps.
#>
param(
    [switch]$SkipVersionBump,
    [switch]$SkipGit
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  Antigravity Auto-Packager" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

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

# --- Step 0: Validate prerequisites ---
Write-Host "[1/6] Validating prerequisites..." -ForegroundColor Yellow
$packageJson = Join-Path $Root "package.json"
if (-not (Test-Path $packageJson)) {
    throw "package.json not found at $Root. Are you in the right workspace?"
}
$currentVersion = (Get-Content $packageJson | ConvertFrom-Json).version
Write-Host "       Current version: v$currentVersion" -ForegroundColor Gray

# --- Step 1: Stage dirty files so npm version patch succeeds ---
if (-not $SkipVersionBump) {
    Write-Host "[2/6] Staging working tree for version bump..." -ForegroundColor Yellow
    Push-Location $Root
    try {
        Invoke-Git "add", "-A"
        $status = git status --porcelain 2>$null
        if ($status) {
            Invoke-Git "commit", "-m", "chore: stage changes before version bump"
            Write-Host "       Staged and committed dirty files." -ForegroundColor Gray
        } else {
            Write-Host "       Working tree is clean." -ForegroundColor Gray
        }

        Write-Host "[3/6] Bumping patch version..." -ForegroundColor Yellow
        $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
        npm run version:patch 2>&1 | Out-Null
        $ErrorActionPreference = $prev
        $newVersion = (Get-Content $packageJson | ConvertFrom-Json).version
        Write-Host "       Bumped: v$currentVersion -> v$newVersion" -ForegroundColor Green
    } finally {
        Pop-Location
    }
} else {
    Write-Host "[2/6] Skipping staging (SkipVersionBump)." -ForegroundColor DarkGray
    Write-Host "[3/6] Skipping version bump." -ForegroundColor DarkGray
    $newVersion = $currentVersion
}

# --- Step 2: Production build via esbuild ---
Write-Host "[4/6] Running production esbuild..." -ForegroundColor Yellow
Push-Location $Root
try {
    node esbuild.config.mjs --production
    if ($LASTEXITCODE -ne 0) { throw "esbuild production build failed with exit code $LASTEXITCODE" }
    Write-Host "       esbuild completed successfully." -ForegroundColor Green
} finally {
    Pop-Location
}

# --- Step 3: Package VSIX ---
Write-Host "[5/6] Packaging VSIX (this takes 3-4 minutes)..." -ForegroundColor Yellow
$vsixName = "antigravity-orchestration-hub-$newVersion.vsix"
$vsixPath = Join-Path $Root $vsixName

# Remove stale VSIX if re-running
if (Test-Path $vsixPath) {
    Remove-Item $vsixPath -Force
    Write-Host "       Removed stale $vsixName" -ForegroundColor DarkGray
}

Push-Location $Root
try {
    # Direct invocation via cmd /c — this is the only pattern proven to reliably complete.
    # vsce takes 3-4 minutes to scan and zip all files, so do NOT set short timeouts.
    # --skip-license prevents the interactive license confirmation prompt from blocking.
    # --no-dependencies is safe because esbuild bundles all node deps into dist/.
    cmd /c "echo y | npx @vscode/vsce package --no-dependencies --skip-license"
    if ($LASTEXITCODE -ne 0) { throw "vsce package failed with exit code $LASTEXITCODE" }
    if (-not (Test-Path $vsixPath)) { throw "Expected VSIX file not found: $vsixPath" }

    $sizeMB = [math]::Round((Get-Item $vsixPath).Length / 1MB, 2)
    Write-Host "       Packaged: $vsixName ($sizeMB MB)" -ForegroundColor Green
} finally {
    Pop-Location
}

# --- Step 4: Git commit & push ---
if (-not $SkipGit) {
    Write-Host "[6/6] Committing and pushing to GitHub..." -ForegroundColor Yellow
    Push-Location $Root
    try {
        Invoke-Git "add", "-A"
        Invoke-Git "commit", "-m", "build: package v$newVersion - automated by Auto-Packager"

        $branch = git rev-parse --abbrev-ref HEAD 2>$null
        Invoke-Git "push", "origin", $branch
        Write-Host "       Pushed to origin/$branch" -ForegroundColor Green
    } finally {
        Pop-Location
    }
} else {
    Write-Host "[6/6] Skipping git operations." -ForegroundColor DarkGray
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  DONE: v$newVersion packaged & ready!" -ForegroundColor Green
Write-Host "  VSIX: $vsixPath" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan
