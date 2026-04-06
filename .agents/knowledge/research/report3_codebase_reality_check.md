# Codebase Reality Check & Bullet-Proof System Blueprint

This report details a deep-dive, 100% coverage analysis of the current Antigravity Orchestration Hub extension codebase located in `./src/`. The objective is to understand *exactly* what the system is currently doing, identify fragile architectural choices, evaluate existing backups/monitors, and lay the foundation for a "Bullet-proof" transition.

---

## 1. Core Engine (`src/engine/`)

### `PollingEngine.ts` (The Heartbeat)
*   **What's actually happening**: This is a relentless loop executing every 2000ms (by default). At each tick, it:
    1. Checks context health (`ContextTracker`).
    2. Randomly (`Math.random() < 0.1`) queries the Python Supervisor `/api/usage` to adjust polling speed if rate limits are critical.
    3. Pings the Supervisor with Telemetry every 30 seconds.
    4. Fetches pending Megaprompts from `/api/dispatch/queue` and settings from `/api/settings/allow_list/queue`.
    5. Triggers the CDP Auto-Accept script across all websockets.
    6. Falls back to rapid-firing native VSCode commands (e.g., `cline.acceptAll`, `continue.confirmCommand`) if CDP fails.
*   **Fragility**: The random chance for throttle checking is non-deterministic. If the Python Supervisor (`5001/5002`) goes down, the `fetch` calls fail silently. The system will stay alive, but Telemetry and Queueing will disconnect seamlessly (which is good for avoiding crashes, but bad for observability).

### `CDPHandler.ts` (The Dominator)
*   **What's actually happening**: Iterates through ports `8997-9003` looking for an exposed Chrome DevTools Protocol debugger. If found, it establishes a WebSocket (`ws://`). It reads `./dist/src/engine/inject/auto_accept.js` from disk and injects it into every active webview using `Runtime.evaluate`.
*   **Fragility**: Needs strict port alignment. If Antigravity isn't launched with `--remote-debugging-port=9000`, this entire subsystem fails. 
*   **Backups**: It's a robust backup plan because if `CDPHandler` is offline, `PollingEngine.ts` will default to executing native IDE commands, maintaining the Auto-Accept loop through standard UI APIs.

### `HandoffProtocol.ts` (The Context Savior)
*   **What's actually happening**: When the `ContextTracker` hits 100%, this script triggers. It forces a `git commit` snapshot automatically. It injects a script via CDP into the Chat Textarea that forces the LLM to write its state into `.handoff_summary_<timestamp>.md`. It uses `vscode.workspace.createFileSystemWatcher` to wait up to 120 seconds for that file to exist. It then uses CDP to hunt the DOM for a button titled "New Chat", clicks it, and injects the loaded summary back into the new context window.
*   **Fragility `[HIGH]`**: Hunting the DOM for a button named `new chat` (`button[aria-label="new chat"]`) is extremely brittle against CSS/HTML updates by the Antigravity frontend engineers. The 120-second timeout on the File System Watcher relies on the LLM complying and writing the file.

### `Watchdog.ts` (The Overseer)
*   **What's actually happening**: Tracks `_lastActivityTime`. If it exceeds 60 seconds (configurable), it executes a Recovery Protocol.
*   **Backups/Monitors**: The Recovery Protocol (defined in `extension.ts`) indiscriminately rapid-fires VS Code commands: `antigravity.retry`, `cline.retry`, `continue.retry`. This acts as an automated "kick" to unstick a stalled agent, making it self-healing.

### `SwarmOrchestrator.ts` (The Architect)
*   **What's actually happening**: Dispatches tasks to `HeadlessExecutor`, `LocalExecutor`, `JulesExecutor`, and `UiQueueProcessor`. It leverages `ContractManager.ts` to build strict `AgentContract` scopes.

---

## 2. Infrastructure & Plumbing

### `src/extension.ts` (The Central Nervous System)
*   **What's actually happening**: Wires all the classes together. Critically, it executes a background installation sequence. It dynamically checks for the `commander-dashboard/node_modules/` folder and prompts automatic installation. It also generates a `Start-SwarmCommander.vbs` VBScript and places it directly into the user's Windows Startup folder (`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup`) to guarantee the Python Supervisor and React Dashboard boot on OS load.
*   **Fragility**: Syncing API keys (`autoContinue.geminiApiKey`) to the Supervisor uses unawaited `fetch` promises. If the Supervisor hasn't booted before the extension loads, those keys aren't synced.

### `src/boltons/` (The Extensibility Layer)
*   **Status**: **NOT DEPRECATED**. These are active.
*   **What's actually happening**: `BoltOnRegistry.ts`, `FileReaderWriterBoltOn.ts`, and `UnitTestingBoltOn.ts` define a modular plugin system. `extension.ts` exposes an API (`registerBoltOn`) that allows *other* VS Code extensions (Spokes) to inject logic into the Hub. 

### `src/commands/` (The User Interface)
*   **What's actually happening**: Files like `SpawnSwarmCommand.ts`, `SyncAllowListCommand.ts`, and `EnableCDPCommand.ts` are bound to VSCode `package.json` command pallet actions. 
*   **Fragility**: Mostly robust CLI wrappers.

### `src/security/` & `src/state/`
*   **What's actually happening**: `ZeroTrustValidator.ts` validates payloads against a hardcoded `BanList.ts` (preventing catastrophic shell commands like `rm -rf /`). `StateManager.ts` utilizes the built-in `ExtensionContext.globalState` to persist usage statistics and toggle switches between VSCode reloads.

---

## 3. The Path to a "Bullet-Proof" System

Based on the reality of the codebase, here are the architectural changes required to create an unbreakable Swarm Hub:

### A. Harden (Do Not Remove) the CDP DOM-Scraping Automation
Because the target environment is the proprietary, standalone Google *Antigravity* application (`Antigravity.exe`)—and not standard VS Code—programmatic API endpoints for controlling the internal conversational UI *do not exist*. CDP automation is not a hack; it is the *only* viable methodology for puppeting the black-box application from the outside.
**The Fix:** Instead of trying to eliminate CDP, we must *harden* the DOM scraping. Instead of hunting for loose `aria-labels` like "new chat", the Node scripts (`enable.js`, etc.) should use structural DOM hierarchies (e.g., matching the specific SVG paths, container classes, or Nth-child indices of the UI layout) to ensure the click targets never miss. Furthermore, using CDP to dynamically inject prompts and automatically click "Continue" directly into the DOM guarantees that the Orchestrator can drive the Antigravity app completely autonomously without requiring internal API access.

### B. Eliminate Silent Daemon Failures
`PollingEngine.ts` and `extension.ts` make `fetch` requests to `localhost:5001`, but quietly catch errors if the Python daemon is dead.
**The Fix:** Implement a `SupervisorDaemonManager` within TypeScript that utilizes `child_process.spawn`. The TS extension should monitor the Python process PID. If the daemon dies, the VS Code extension should automatically resuscitate it, removing the reliance on the Windows VBS Startup script for heartbeat persistence.

### C. Formalize the Webhook Yield
Watchdogs watching for `.handoff_summary.md` creation are race-condition prone.
**The Fix:** As outlined in the CDP Automation Report, the local system must expose a strict webhook. The extension should spin up a tiny internal Express/HTTP server to receive literal POST requests (`/api/yield`) directly from the Agent's shell, completely bypassing File System polling delays.

### D. Centralize State via SQLite
Currently, state is split. `StateManager.ts` uses VSCode's Memory/GlobalState, while the Python Daemon uses `swarm_state.db`. 
**The Fix:** The Python Daemon's SQLite database should be the absolute Single Source of Truth. `StateManager.ts` should be stripped down to a proxy client that queries `http://localhost:5001` for configuration, ensuring that the React Dashboard, the Python Daemon, and the VSCode Extension are mathematically synchronized.
