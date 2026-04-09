# Antigravity Orchestration Hub - DOM Matrix Index

This matrix acts as the singular source of truth for the Native Backdoor and CDP fallback scripts to understand the shape of the `Antigravity.exe` Chromium wrapper application. Note that Antigravity is a distinct executable built on top of the VS Code foundation; its DOM structures uniquely encapsulate AI-driven components.

## Core Partitions
Antigravity operates across multiple webviews. While historically accessed via CDP Polling on Port 9000 (legacy), modern interaction is driven directly through the **Native Backdoor WebSocket (Port 5005)** injected into the renderer. The container targets are identified by their DOM footprint:

1. **[Agent Manager & Workspaces](file:///c:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/dom_map/agent_manager_panel.md)**
   - Responsible for macro-orchestration: spawning native new agents, switching deep workspace contexts, and jumping conversational threads.
   - Primary class container: `.monaco-list`, `.split-view-view`

2. **[Chat Panel & Sidebar](file:///c:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/dom_map/chat_panel.md)**
   - Responsible for micro-execution: agent interactions, generating text, model switching (Planning vs Fast), and tool responses.
   - Primary class container: `.monaco-pane-view`, `.chat-view`

3. **Main Editing Canvas (Reserved)**
   - Responsible for code tabs, diagnostics, and code diffing.
   - Primary class container: `.editor-container`

## Structural Defense Guarantee
Any orchestration script (like `ClickingEngine.ts` or `HandoffProtocol.ts`) must reference DOM hierarchies stored here. If an auto-update of Antigravity breaks the DOM structure, `dom_auditor.py` intercepts the update and prevents execution until these maps are manually adjusted.
