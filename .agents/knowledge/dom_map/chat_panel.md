# Antigravity DOM Matrix: Agent Panel & Context

*This document is the absolute structural truth for Antigravity's Agent Panel and Chat Interfaces.*

## 1. Webview Topography
The Main IDE is accessible directly via the **Native Backdoor WebSocket (Port 5005)** injected by Supersmooth Patching. The agent panel lives natively inside `.antigravity-agent-side-panel` or an encapsulating `<webview>` that previously required CDP injection to isolate, but is now natively bridged.

## 2. Precise Element Taxonomy

### 2.1 The Conversation Stream
- **Chat View:** `.chat-view`, `.interactive-session`
- **Tool Interactions:** `.chat-tool-call`, `[data-testid*="tool-call"]`
- **Dialogs/Prompts:** `[role="dialog"]`, `.monaco-dialog-modal-block`

### 2.2 Action Interfaces (Inputs & Control)
- **Primary Input:** `textarea.chat-input`, `[data-testid="chat-input"]`
- **Submit / Send Message:** `button[title="Send"]`, `[aria-label*="Submit"]`, `[class*="send-icon"]`
- **New Conversation (+):** `.header-actions [title*="New Chat"]`, `[aria-label="New Conversation"]`

**2.2.1 Adding Context & Media**
To add images or files, orchestrators must trigger the file picker overlay.
- **Add Content Button:** `button[title*="Add content"]`, `[aria-label="Add Content"]`
- **Add Media (From Menu):** `[role="menuitem"]:contains("Add media")`, `.action-label:contains("media")`
- **Native OS File Picker:** *Note: In native Backdoor execution, interacting with the `<input type="file">` directly is preferred over clicking if the OS-level dialog blocks the thread. Otherwise, simulate click and bridge native OS commands.* `input[type="file"]`

**2.2.2 Mode Switching (Planning / Fast)**
Used to dictate the tempo and autonomy depth before query submission.
- **Mode Dropdown Toggle:** `button[aria-label*="Mode"]`, `.mode-selector-btn`
- **Select "Planning":** `[role="option"]:contains("Planning")`
- **Select "Fast":** `[role="option"]:contains("Fast")`

**2.2.3 Model / LLM Routing**
Dynamically adjusting inference endpoints based on task complexity.
- **Model Selector Dropdown:** `button[title*="Select model"]`, `.model-selector-btn`
- **Select Heavy (Gemini High):** `[role="option"]:contains("Gemini 3.1 Pro (High)")`
- **Select Heavy (Claude):** `[role="option"]:contains("Claude Opus 4.6")`
- **Select Light (Gemini Flash):** `[role="option"]:contains("Gemini 3 Flash")`

**2.2.4 History & Past Conversations**
Accessing previous threads and context state.
- **History Button:** `button[title*="History"]`, `button[aria-label="Past Conversations"]`
- **Conversation List Item:** `[role="listitem"] .conversation-label`, `.history-item`

### 2.3 Approvals & Execution Buttons
- **Terminal Execution:** 
  - `[data-testid="run-in-terminal"]`
  - `.terminal-accept-button`
  - `button:contains("Run in terminal")`
- **Code Accept / Apply:**
  - `[data-testid="accept-button"]`
  - `.codicon-check`
  - `button[data-action="accept"]`

## 3. The Stall Indicators Matrix
If an agent script is polling and detects these text strings statically without changes for >60s, the system has stalled.
- **Visual Spinners:** `.loading-spinner`, `progress`
- **Text Indicators:**
  - `"Run command?"` (Code module header blocked waiting for auth)
  - `"Waiting..."` (Background stream detachment marker)
  - `"agent execution terminated due to error"`
  - `"continue generating"`

## 4. The Interaction Mandate (PointerEvents)
**NEVER** rely on `.click()`. Standard automation will fail due to transparent IDE overlays tracking mouse exits. 

All interaction must use:
1. `getBoundingClientRect()` to locate the center axis.
2. `elementFromPoint(x, y)` to detect transparent blockers.
3. Full emit of `PointerEvent('pointerdown')`, `MouseEvent('mousedown')`, `mouseup`, `click`, `focus()`.