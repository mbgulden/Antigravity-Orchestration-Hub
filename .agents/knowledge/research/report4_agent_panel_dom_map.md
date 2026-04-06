# Report 4: Antigravity Agent Panel & DOM Dynamics

**Origin:** Forensic analysis of CDP targets, `dom_dump_root.html` extraction, and cross-referencing the `Antigravity Extensions Reference Encyclopedia` against user-provided feedback (Stall Indicators: "Run command?", "Waiting...").

## 1. Architectural Reality Check (Why basic methods fail)
Antigravity is NOT a standard web application. It runs as a multiprocess Electron architecture modeled heavily on the VS Code framework but with significant AI-focused modifications.

### 1.1 Webview Isolation
The "Agent Panel" does not live in the primary `document.body` of the main window. It exists inside isolated `<webview>` elements or deeply nested `#shadow-root` containers.
*   **Implication:** A blind `document.querySelector('.submit')` at the root document will return `null`. Automation MUST use recursive shadow-piercing logic (e.g., `findElementsPiercingShadow`), or directly connect to the specific webview instance over the dynamically allocated CDP port.

### 1.2 The "Ghost Block" Effect (Transparent Overlays)
When the application attempts to prevent user interaction (e.g., during AI generation, network calls, or scrolling), it casts an invisible `div` overlay across the viewport.
*   **Implication:** Synthesizing standard `HTMLElement.click()` events will trigger exactly nothing, because the click impacts the transparent overlay. True CDP automation must evaluate physical coordinates, detect the overlying node, disable its pointer events, and fire manual `PointerEvent` sequences.

## 2. The Comprehensive Agent Panel DOM Map

By extracting the patterns from `antigravity-auto-accept-master` and analyzing the UI behaviors:

### Container Contexts
Buttons are nearly always grouped in situational blocks. Finding the button requires verifying its context to prevent accidentally clicking global IDE controls.
- `.antigravity-agent-side-panel` - The root container for the agent flow.
- `.interactive-session` - The overarching chat stream.
- `[role="dialog"]`, `.notification-toast`, `.monaco-dialog-box` - Transient popups asking for immediate intervention.
- `.chat-tool-call`, `[data-testid*="tool-call"]` - Action blocks proposing specific code/terminal actions.

### Target: Action & Accept Buttons
- **Submit / New / Accept:** `[data-testid="accept-button"]`, `button[title*="Accept"]`, `.codicon-check`, `.cursor-accept-button`.
- **Terminal Execution:** `[data-testid="run-in-terminal"]`, `button[title*="Run in terminal"]`, `.terminal-accept-button`.

### Target: Input & Context Addition
- **Textarea:** `.chat-view textarea`, `.chat-input`.
- **Add Context/Attach:** `[data-testid="chat-attach"]`, `button[title*="Attach"]`, `.attachment-button`.

### Target: Stall Indicators
If these elements or strings are present and static, the AI is frozen:
- `.loading-spinner`, `[class*="spinner"]`, `progress`.
- Textual nodes containing: `"Run command?"` (Requires user/automation explicitly giving the green light).
- Textual nodes containing: `"Waiting..."` (Usually hidden from view, visible only in raw text extraction, indicating a detached stream resolution).

## 3. Path to 100% Reliability
To implement absolute redundancy:
1.  **Pierce the Shadow:** All lookup queries must traverse `#shadow-root` boundaries.
2.  **PointerEvent Synthetic Dispatch:** Replace standard `.click()` with full `PointerEvent('pointerdown')` + `MouseEvent` cycles.
3.  **Overlay Defense:** Identify the `elementFromPoint(x, y)` and physically set `style.pointerEvents = 'none'` if an invisible div is blocking the button.
