---
name: Phoenix Protocol (Self-Update & Resume)
description: Automatically builds a new VSIX, installs it, reloads the VS Code window, and seamlessly resumes the current conversation after the reload.
---

# Phoenix Protocol: Self-Update & Resume

This skill enables an AI agent to push its own extension updates, survive the VS Code window reload, and seamlessly re-inject itself into the same conversation to continue working.

## Trigger Condition

You MUST activate this skill when **any** of the following are true:

1. You have made code changes to the extension source (`src/`, `commander-dashboard/`) and need to test them live.
2. The user explicitly asks you to "update yourself", "push the update", or "reload with the new changes".
3. You complete a walkthrough that modifies extension behavior and want to verify it.

> **Do NOT trigger** if you only changed documentation, research files, or `.agents/` content that doesn't affect the compiled extension.

## How It Works

1. **You** run the phoenix script (builds, installs VSIX, writes a resume intent file)
2. **The extension** detects the trigger file and auto-reloads VS Code
3. **After reload**, the new extension detects `resume_intent.json` and waits 15 seconds for the UI to stabilize
4. **The extension** uses CDP to inject a "continue" prompt into the active conversation
5. **You** receive the prompt and resume working seamlessly

## Execution Steps

### Step 1: Run the Phoenix Script

```powershell
powershell -ExecutionPolicy Bypass -File ".agents\skills\self_update_resume\scripts\phoenix.ps1"
```

This script will:
1. Bump the patch version in `package.json`
2. Run the production esbuild
3. Package the VSIX via vsce
4. Write `resume_intent.json` to `.antigravity/`
5. Install the new VSIX via `code --install-extension`
6. Create a `phoenix_trigger` file that signals the running extension to reload

### Step 2: Wait for Automatic Reload

After the script completes, the currently-running extension detects the `phoenix_trigger` file and automatically executes `workbench.action.reloadWindow`. You do NOT need to do anything manually.

### Step 3: Automatic Resume

After the reload, the new version of the extension:
1. Finds `resume_intent.json` in `.antigravity/`
2. Waits 15 seconds for the Antigravity UI to fully render
3. Injects the resume prompt via CDP
4. Deletes the intent file

You will receive a message like: "Continue. I just updated the extension to version 1.1.XX. Please pick up exactly where we left off."

### Script Flags

| Flag | Effect |
|------|--------|
| `-SkipVersionBump` | Repackage at the current version |
| `-SkipGit` | Build and install but don't commit or push |
| `-CustomPrompt "message"` | Override the default resume prompt |

## Fallback (Manual Resume)

If CDP is not connected after reload, the extension copies the resume prompt to the clipboard and shows a notification. You can paste it manually.

## Important Notes

- The resume intent file expires after 5 minutes. If VS Code takes longer to reload, the intent is ignored.
- VS Code preserves sidebar state across reloads, so the same conversation will be visible.
- The `phoenix_trigger` file watcher polls every 2 seconds.
