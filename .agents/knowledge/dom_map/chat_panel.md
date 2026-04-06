# Antigravity DOM Matrix: Agent Panel & Context

*This document is the absolute structural truth for Antigravity's Agent Panel and Chat Interfaces.*

## 1. Webview Topography
The Main IDE is `port: 9000` (or dynamically assigned port). The agent panel lives natively inside either `.antigravity-agent-side-panel` or an encapsulating `<webview>` that requires CDP injection to isolate.

## 2. Precise Element Taxonomy

### 2.1 The Conversation Stream
- **Chat View:** `.chat-view`, `.interactive-session`
- **Tool Interactions:** `.chat-tool-call`, `[data-testid*="tool-call"]`
- **Dialogs/Prompts:** `[role="dialog"]`, `.monaco-dialog-modal-block`

### 2.2 Action Interfaces (Inputs & Control)
- **Primary Input:** `textarea.chat-input`, `[data-testid="chat-input"]`
- **Submit / Send Message:** `button[title="Send"]`, `[aria-label*="Submit"]`, `[class*="send-icon"]`
- **New Conversation (+):** `.header-actions [title*="New Chat"]`, `[aria-label="New Conversation"]`
- **Attach Context (+):** `button[title*="Attach"]`, `[class*="attachment"]`, `[data-testid="chat-attach"]`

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