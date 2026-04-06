# Phase 2.5 Implementation Plan: Defensive CDP Mapping Architecture

To ensure that the "Hardened CDP Targeting" we implemented in Phase 2 never breaks unexpectedly when `Antigravity.exe` receives an update, we must construct a Defensible DOM Architecture. This phase builds a living map of the application and automates structural auditing.

## User Review Required
> [!IMPORTANT]
> The automated structural auditor will connect directly to Antigravity's CDP port (9000) during normal operation to verify the Map. Make sure your active Swarm instances aren't operating strictly classified data during the mapping phase, as the node tree outlines will be evaluated locally.

---

## Proposed Changes

### 1. The Living DOM Map Database
We will establish an official structural map of the `Antigravity.exe` UI. This allows swarm agents to instantly look up complex element targets (like the chat input, settings sliders, and tool-call elements) without guessing.

#### [NEW] `.agents/knowledge/dom_map/`
- **`index.md`**: The root map detailing the high-level Electron `webview` topography.
- **`chat_panel.md`**: Structural hierarchy specific to the Antigravity Swarm Chat (`.monaco-pane-view`, `.header-actions`, etc.).
- **`editor.md`**: Target hooks for the active code editor to intercept text markers.

### 2. Automated Structural Auditor 
Instead of waiting for Swarm failure to tell us an API update broke our interface, we build an active defense line.

#### [NEW] `.agents/scripts/dom_auditor.py`
A Python observer script that automatically runs after every Antigravity update (or daily).
- Polls `http://127.0.0.1:9000/json/list` to find all active `webviews`.
- Connects via WebSocket, executes `document.body.outerHTML`.
- Strips content strings, leaving strictly the HTML tag structures and class names.
- Compares the "Current Hash" to the documented "Golden Hash" in the DOM Map.
- If it detects drift (e.g., `.header-actions` was renamed to `.top-bar`), it throws a `Warning: CDP Drift` alert to the Orchestrator, pausing operations before catastrophically failing a swarm handoff.

### 3. VSIX Build & Deployment
After solidifying the CDP Hardening and DOM Auditor, we will compile the final deployable artifact.

#### [MODIFY] `package.json`
- Ensure `@vscode/vsce` is perfectly aligned.

#### [NEW] Custom Deployment Pipeline (`.agents/workflows/deploy_vsix.md`)
- A localized markdown workflow standardizing the build process:
  1. `npm install`
  2. `npm run compile` and `npm run build`
  3. `npx vsce package --no-dependencies`
- Yields a finalized `antigravity-orchestration-hub-1.1.53.vsix` file ready for installation.

---

## Verification Plan & Workflow

### User Workflow
Once this plan is executed, you will:
1. Turn off all standalone `Antigravity.exe` windows.
2. Terminate any stray PowerShell processes using: `Stop-Process -Name "Antigravity" -Force`
3. Hit `F5` in VSCode to run the Extension Development Host, OR manually install the newly generated `.vsix` from the root directory.
4. From the Command Palette, run `Auto-Continue: Enable CDP Mode`.
5. Run the new `python .agents/scripts/dom_auditor.py` script.
6. The terminal will output `DOM Topography Matches Golden Map` and structurally verify the new "New Chat" logic runs cleanly.
