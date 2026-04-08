@echo off
REM Antigravity VSIX Packager - wraps vsce with --skip-license to avoid interactive prompts
REM --no-dependencies is safe because esbuild bundles all node deps into dist/extension.js
REM --skip-license prevents the interactive license confirmation prompt from hanging CI
npx @vscode/vsce package --no-dependencies --skip-license
