# Phase 6: Agent Manager Pro (The Core UI)

## Overview
This phase pivots the Hub from a rigid backend router into a cohesive Single-Pane-of-Glass Command Center. It extracts the raw GUI and scheduling architecture concepts formulated in the legacy `phase_5_agent_manager_pro.md` discussions.

## Actionable Capabilities & Workflows

### 1. The React SPA Dash Upgrade
**The Problem**: The existing Dashboards rely heavily on raw template-literal HTML string injection. It does not scale to interactive components like drag-and-drop elements and data feeds.
**The Execution**:
- Upgrade the WebView UI Toolkit by bundling a compiled React App utilizing `react-beautiful-dnd` and `react-big-calendar`. 
- Completely eliminate page navigation in favor of a universal dashboard.

### 2. Live Fleet Telemetry
**The Problem**: When Headless or Jules background tasks spawn, the user is effectively "blind" until an artifact is written to the drive.
**The Execution**:
- Pipe the native WebSocket stream bi-directionally between the Orchestrator Daemon and Webview React SPA. 
- Build "Agent Cards" corresponding to physical execution contexts (e.g., Antigravity Gemini instances vs Local Llama 3 8B heads).
- Display explicit streaming standard output in popover UI components so developers clearly see real-time reasoning trails of locked processes.

### 3. The "AI Calendar" Scheduling Engine
**The Problem**: Agents can only be used as reactive one-off script runners. 
**The Execution**:
- Introduce a local cron-like visual scheduling engine directly inside the MVP agent panel.
- Allow users to drag persistent rules (e.g., "Full Codebase Unit Test Audit") into a specific time block and assign particular worker tiers (e.g., "DeepSeek Server") to run it recursively while the human is asleep.

### 4. Swarm Concurrency via Agent Manager Map
**The Problem**: We need to spawn parallel agents, but blindly clicking the UI breaks DOM state. 
**The Execution**:
- Implement the `agent_manager_panel.md` logic over the Native Backdoor port to safely traverse `.monaco-list`. 
- Leverage `SwarmLockManager` to securely orchestrate *concurrent* Gemini Flash instances branching from separate active `.workspace-branch` UI elements without DOM state collisions.
