# Antigravity Orchestration Hub - DOM Matrix Index

This matrix acts as the singular source of truth for the CDP automation bots to understand the shape of the `Antigravity.exe` Chromium wrapper application.

## Core Partitions
Antigravity operates in multiple webviews across the same CDP Port (9000). The auditor script separates targets by their primary container paths:

1. **[Chat Panel & Sidebar](file:///c:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/dom_map/chat_panel.md)**
   - Responsible for agent interactions, 'New Chat' buttons, generating text, and tool responses.
   - Primary class container: `.monaco-pane-view`, `.chat-view`

2. **Main Editing Canvas (Reserved)**
   - Responsible for code tabs, diagnostics, and code diffing.
   - Primary class container: `.editor-container`

## Structural Defense Guarantee
Any orchestration script (like `ClickingEngine.ts` or `HandoffProtocol.ts`) must reference DOM hierarchies stored here. If an auto-update of Antigravity breaks the DOM structure, `dom_auditor.py` intercepts the update and prevents execution until these maps are manually adjusted.
