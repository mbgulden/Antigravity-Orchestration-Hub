---
name: Auto-Packager
description: Automatically increments application version and generates a packaged .vsix file via 'npm run package' upon completion of walkthrough.md. 
---

# Auto-Packager Skill

This skill enforces a continuous-deployment cycle for the Antigravity Orchestration Hub by linking task documentation with the build system.

## Trigger Condition

You MUST activate this skill when **any** of the following are true:

1. You finalize a `walkthrough.md` summarizing completed work on the extension's TypeScript source code (`src/`), build config, or `package.json`.
2. The user explicitly asks you to "package", "build a VSIX", or "compile a new version".
3. You complete a bugfix or feature that modifies files under `src/`, `dist/`, or `commander-dashboard/`.

> **Do NOT trigger** for changes that only touch documentation, `.agents/`, research files, or non-extension code.

## Execution Steps

Run the automated packaging script. This single command handles the full pipeline:

```powershell
powershell -ExecutionPolicy Bypass -File ".agents\skills\auto_packager\scripts\package.ps1"
```

The script performs these steps automatically:
1. **Stages dirty files** so the git tree is clean for `npm version patch`.
2. **Bumps the patch version** in `package.json` (e.g. 1.1.56 → 1.1.57).
3. **Runs a production esbuild** to compile `dist/extension.js` and all injection scripts.
4. **Packages the VSIX** via `vsce package --no-dependencies --skip-license`.
5. **Commits and pushes** the new build to the current git branch.

### Script Flags

| Flag | Effect |
|------|--------|
| `-SkipVersionBump` | Repackage at the current version (useful for retry after a failed push) |
| `-SkipGit` | Build the VSIX but don't commit or push |

### Critical Quirks (Documented Failures)

These are hard-won lessons from debugging packaging failures:

1. **`vsce` takes 3-4 minutes** to scan and zip files. Do NOT set timeouts shorter than 5 minutes.
2. **`--skip-license`** is required — without it, `vsce` shows an interactive license confirmation prompt that hangs non-interactive shells.
3. **`--no-dependencies`** is required — esbuild already bundles all `node_modules` deps into `dist/extension.js`, so including raw deps bloats the VSIX from ~2.5 MB to ~15 MB.
4. **Stale node processes** from previous failed packaging attempts will block `vsce`. If packaging hangs, kill orphaned node processes first.
5. **PowerShell's Process API** cannot reliably pipe stdin to `npx` subprocess trees due to .NET deadlocks. Always use `cmd /c` for the vsce invocation.
6. **`npm version patch`** fails if the git working tree is dirty. The script auto-commits dirty files before bumping.

### Fallback (if the script fails)

If the PowerShell script fails for any reason, execute these steps manually **in order**:

```powershell
# 1. Kill any stale node processes from previous attempts
Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force

# 2. Stage and commit any dirty files
git add -A ; git commit -m "chore: stage before build"

# 3. Bump version
npm run version:patch

# 4. Production build
node esbuild.config.mjs --production

# 5. Package VSIX
cmd /c "echo y | npx @vscode/vsce package --no-dependencies --skip-license"

# 6. Commit and push
git add -A ; git commit -m "build: package vX.Y.Z" ; git push
```

## Post-Execution

After the VSIX is generated, inform the user with:
- The new version number
- The file size in MB
- The git branch it was pushed to
- Remind them they can install it via: `code --install-extension <filename>.vsix`

## Important Notes

- **Never** run `npm run deploy` or `npm run publish:vsce` unless the user explicitly requests a marketplace publish.
