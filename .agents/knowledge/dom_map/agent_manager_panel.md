# Antigravity DOM Matrix: Agent Manager & Workspaces

*This document defines the structural truth for Macro-Orchestration views within Antigravity.exe, specifically targeting the native Workspace and Agent Control Panels.*

## 1. Topography
The Agent Manager is typically hosted within a standard VS Code / Antigravity Sidebar viewlet (`.split-view-view`). The controls inside this sidebar allow orchestration scripts to jump between contexts, instantiate new agents, and shift entire workspace paradigms dynamically. All interaction assumes execution via the **Native Backdoor WebSocket (Port 5005)**.

## 2. Navigational Anchors (Activating the View)

### 2.1 The Omni-Buttons
The title bar area hosts global commands.
- **Open Agent Manager Button:** `[aria-label*="Open Agent Manager"]`, `.action-item [title*="Agent Manager"]`
- **Command Palette Equivalent:** `Ctrl+E` or `Cmd+E` translates internally to executing `workbench.action.agentManager.open` or simply sending a programmatic command rather than simulating a DOM click when using the Backdoor.

## 3. The Agent Manager Sidebar (`.sidebar`)

Once the sidebar is deployed, the structure inherently relies on the `monaco-list` virtual rendering engine.

### 3.1 Primary Actions
These commands spawn overarching tasks directly within the current workspace.
- **New Conversation (+):**
  - High specificity: `.monaco-list-row [aria-label="New Conversation"]`
  - Text Content fallback: `[title="New Conversation"], button:contains("New Conversation")`
- **Conversation History:**
  - High specificity: `.monaco-list-row [aria-label="Conversation History"]`
  - Text Content fallback: `[title="Conversation History"]`

### 3.2 The Workspace Matrix
The core intelligence scaling function resides in traversing workspaces and active agent sessions. 
The container is identified normally by `.pane-body .monaco-list` targeting the "Workspaces" header namespace.

- **Workspace Header/Toggle:** `.monaco-list-row:has(.monaco-icon-label:contains("Workspaces"))`, `[aria-label*="Workspaces"]`
- **Root Workspace Items (e.g. Antigravity Orchestration Hub):**
  - `.monaco-list-row[aria-level="1"]` where `.name` contains the project title.
  - To expand/collapse: Click the caret/twistie inside `.monaco-list-row:has(.name:contains("{WORKSPACE_NAME}")) .monaco-tl-twistie`
- **Child Conversation Instances (e.g. "Restoring Antigravity Extension..."):**
  - `.monaco-list-row[aria-level="2"]` under a specific expanded workspace parent.
  - Tracking duration properties: `.monaco-icon-label-description` or `.label-description` often holds timestamps like `10m` or `now`.
- **See All / Expanding Sets:**
  - `[title*="See all"]`, `.monaco-list-row:contains("See all")`

### 3.3 Bottom Action / Footer Commands
Located persistently at the bottom left.
- **Settings (Gear Icon):** `[aria-label="Settings"]`, `.action-item:has(.codicon-settings)`
- **Provide Feedback:** `[aria-label="Provide Feedback"]`, `a:contains("Provide Feedback")`
- **More (...) Options:** `[aria-label="More"]`, `[title="More"]`

## 4. Automation & Performance Mandate
Virtual lists (like `.monaco-list`) actively unmount elements that scroll out of view (DOM virtualization). 
**CRITICAL RULE:** If an orchestration script searches for "Fixing Antigravity Exten..." and it is off-screen, `document.querySelector` will fail. The orchestration bot **must** simulate synthetic mouse wheel scrolls (`wheel` event or `Element.scrollBy`) on the `.monaco-scrollable-element` wrapper until the target `.monaco-list-row` mounts, before performing the PointerEvent click protocol.
