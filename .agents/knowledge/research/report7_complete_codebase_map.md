# Report 7: Complete Codebase Map & Dependency Analysis

**Date:** 2026-04-08  
**Version:** v1.1.57  
**Purpose:** Exhaustive file-by-file map of the Antigravity Orchestration Hub extension to support debugging and future architectural decisions.

---

## Project Root Structure

```
Antigravity Orchestration Hub/
├── .agents/                    # Agent tooling, skills, knowledge base
├── .antigravity/               # Runtime workspace sync data
├── .git/                       # Git repository
├── .github/                    # GitHub workflows
├── .gitignore                  # 17 lines
├── .vscodeignore               # 42 lines — controls VSIX packaging
├── assets/                     # Extension branding assets
├── commander-dashboard/        # React Vite dashboard (Swarm Commander)
├── dist/                       # esbuild output (production bundle)
├── esbuild.config.mjs          # 93 lines — 3 entry points
├── node_modules/               # NPM dependencies
├── package.json                # 156 lines — extension manifest
├── src/                        # TypeScript source code
├── tests/                      # Integration tests (excluded from build)
└── tsconfig.json               # 25 lines
```

---

## Source Code File Map (`src/`)

### Entry Point

| File | Lines | Size | Purpose |
|---|---|---|---|
| `extension.ts` | 421 | 18.5 KB | Main `activate()`/`deactivate()`. Orchestrates all module initialization, command registration, and lifecycle management. |

**Critical Path:** Lines 44-416 = `activate()` function. Creates 15+ class instances, registers 12 commands, sets up 4 status bar items, starts background processes.

**Key Imports:** StateManager, StatusBar, PollingEngine, BanList, Watchdog, ContextTracker, HandoffProtocol, DashboardWebview, SyncEngine, SystemOptimizer, SwarmLockManager, ContractManager, SwarmOrchestrator, CDPHandler, SwarmWebview, BoltOnRegistry, ZeroTrustValidator, FileReaderWriterBoltOn, BudgetManager, UnitTestingBoltOn, ExternalBoltOnAdapter, SupervisorDaemonManager, checkGlobalTOS, + 9 command registration functions.

---

### State Management (`src/state/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `StateManager.ts` | 185 | 6.5 KB | Manages global extension state, proxies stats to SQLite daemon at `http://127.0.0.1:5001`. Key interfaces: `AutoContinueStats`. Optimistic cache with async dispatch to daemon. |

**External Dependencies:** `http` (Node native), `vscode`  
**Runtime Dependencies:** Python Supervisor Daemon on port 5001

---

### Engine Layer (`src/engine/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `PollingEngine.ts` | 219 | 8.4 KB | Core auto-accept loop. Ticks every N ms, checks context health, pings telemetry, dispatches megaprompts from dashboard queue, monitors CDP health. |
| `CDPHandler.ts` | 374 | 15.9 KB | WebSocket connections to Chromium debugging targets. Port scanning (9000-9003, 9222, 9229, 5858). Heartbeat monitoring, reconnection logic. Key methods: `start()`, `stop()`, `reconnect()`, `executeGlobalScript()`, `createNewConversation()`, `injectPrompt()`. |
| `ContextTracker.ts` | 395 | 15.9 KB | Token counting via **tiktoken WASM** (cl100k_base encoding). Tracks burn rate, budget projections, agent heartbeats. Writes to `~/.gemini/antigravity/active_sessions/`. Dynamically adjusts token limits based on detected model (Gemini, Claude, GPT-4). **⚠️ WASM dependency is the crash point.** |
| `HandoffProtocol.ts` | 292 | 14.0 KB | Graceful context handoff when token limit reached. Captures git snapshot, injects override prompt via CDP, waits for webhook yield on port 5003, archives summary, spawns new conversation. |
| `SyncEngine.ts` | 292 | 11.3 KB | Bidirectional sync between `~/.gemini/antigravity` and workspace `.antigravity/gemini_sync/`. Policy-based filtering (allowed dirs, extensions, max file size). Budget-capped at 2 GB. |
| `SystemOptimizer.ts` | 101 | 3.9 KB | Background RAM flush (via `schtasks`), temp file purge from `~/.gemini/antigravity/tmp/`. |
| `Watchdog.ts` | 70 | 2.7 KB | Monitors agent inactivity. Triggers recovery protocol after configurable timeout. |
| `BudgetManager.ts` | 118 | 4.1 KB | Singleton. Tracks per-thread token usage across Headless API, Local AI, and Antigravity UI execution heads. |
| `SwarmOrchestrator.ts` | 134 | 6.4 KB | Routes decomposed megaprompt contracts to HeadlessExecutor, LocalExecutor, JulesExecutor, or UiQueueProcessor based on `targetHead`. Provisions the Swarm CLI script. |
| `SwarmPlanner.ts` | 148 | 7.3 KB | LLM-powered megaprompt decomposition using Gemini API. Auto-selects best available model from a 16-model fallback chain (Gemini 3.1 → 1.5). |
| `HeadlessExecutor.ts` | 256 | 11.8 KB | Executes AgentContracts via direct Gemini API calls with tool use (function calling). Streams logs to DashboardWebview. 15-iteration max loop. |
| `LocalExecutor.ts` | 62 | 2.9 KB | MVP placeholder for local LLM execution. Simulates work with auto-summary at 80% context capacity. |
| `JulesExecutor.ts` | 137 | 6.9 KB | Pushes code to GitHub, spawns `jules remote new --repo . --session "..."`. Logs to `.agents/artifacts/swarm_dashboard.md`. |
| `UiQueueProcessor.ts` | 82 | 3.1 KB | Sequentially processes Antigravity UI tasks. Waits for contract file deletion via `fs.watch` + polling fallback. |
| `ContractManager.ts` | 118 | 4.8 KB | CRUD for AgentContract JSON files in `.antigravity/contracts/`. Generates enforcement prompts with directory restrictions, mutex locks, and completion signals. |
| `SwarmLockManager.ts` | 185 | 6.6 KB | File-based mutex locks in `.antigravity/swarm_locks.json`. FileSystemWatcher for real-time lock change notifications. |
| `LineageManager.ts` | 301 | 11.9 KB | Manages thread lineage metadata, active sessions, global conversations (brain scan), and archived summaries. |
| `SwarmCLI.ts` | 70 | 2.2 KB | Exported string constant containing the CLI Node.js script for agents to acquire/release mutex locks. |
| `AntigravityAPI.ts` | 129 | 4.3 KB | HTTP client to the Antigravity Language Server. Process scanning for port/auth-token discovery. Model quota status. |
| `ProcessScanner.ts` | 56 | 2.2 KB | OS-level process scanning (`wmic` on Windows, `ps` on Unix) to find AI language server processes. |
| `SupervisorDaemonManager.ts` | 67 | 2.6 KB | Spawns and manages Python supervisor daemon and React dashboard as child processes. Auto-resuscitation on crash. |

---

### Engine Injection Scripts (`src/engine/inject/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `auto_accept.ts` | 290 | 11.7 KB | IIFE injected into Antigravity webview via CDP. Click loop, circuit breaker, thought streaming to supervisor, summary widget, tab cycling. |
| `modules/` | — | — | Sub-modules for DomUtils, ClickingEngine, OverlayManager, SummaryWidget, TabCycler, State |

---

### UI Layer (`src/ui/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `StatusBar.ts` | 139 | 5.8 KB | Creates 4 status bar items: Auto-Continue toggle, Orchestration Hub link, Hub Settings, Swarm CDP status. All items call `.show()` in `update()`. |
| `DashboardWebview.ts` | ~650 | 26.5 KB | Full React-in-webview lineage dashboard with real-time stats, conversation heuristics, and active session monitoring. |
| `SwarmWebview.ts` | ~500 | 21.1 KB | Swarm orchestration webview with contract management and budget visualization. |

---

### Commands (`src/commands/`)

| File | Lines | Size | Registered Command |
|---|---|---|---|
| `ToggleCommand.ts` | ~65 | 2.6 KB | `auto-continue.toggle` |
| `SettingsCommand.ts` | ~10 | 282 B | `auto-continue.settings` |
| `DashboardCommand.ts` | ~15 | 509 B | `auto-continue.dashboard` |
| `ForceSyncCommand.ts` | ~30 | 1.2 KB | `auto-continue.forceSync` |
| `SpawnSwarmCommand.ts` | ~40 | 1.5 KB | `auto-continue.swarm.spawnDelegates` + `auto-continue.swarm.dispatchHeadless` |
| `EnableCDPCommand.ts` | ~120 | 5.3 KB | `auto-continue.enableCDP` |
| `CreateShortcutCommand.ts` | ~45 | 1.8 KB | `auto-continue.swarm.createShortcut` |
| `RAMFlushCommand.ts` | ~50 | 1.9 KB | `auto-continue.ram.flush` |
| `SyncAllowListCommand.ts` | 64 | 2.8 KB | `auto-continue.syncAllowListNative` |

---

### Bolt-On System (`src/boltons/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `types.ts` | ~55 | 2.2 KB | `IAgentBoltOn` interface, `BoltOnExecutionState`, `BoltOnResult` |
| `BoltOnRegistry.ts` | ~55 | 2.1 KB | Registry pattern for bolt-on plugins. `register()`, `get()`, `getAll()`. |
| `ExternalBoltOnAdapter.ts` | ~80 | 3.4 KB | Wraps external spoke registrations into the bolt-on interface. |
| `impl/FileReaderWriterBoltOn.ts` | ~170 | 7.2 KB | File read/write with contract validation and mutex lock enforcement. |
| `impl/UnitTestingBoltOn.ts` | ~100 | 4.0 KB | Automated test runner bolt-on. |
| `impl/UnitTestingBoltOn.test.ts` | ~90 | 3.7 KB | Test suite. |
| `BoltOnRegistry.test.ts` | ~55 | 2.2 KB | Test suite. |

---

### Security (`src/security/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `BanList.ts` | ~65 | 2.6 KB | Terminal command ban list with regex pattern matching. |
| `ZeroTrustValidator.ts` | ~100 | 4.3 KB | Pre/post execution validation for bolt-on tool calls. |
| `ZeroTrustValidator.test.ts` | ~110 | 4.8 KB | Test suite. |

---

### Utilities (`src/utils/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `tos.ts` | 30 | 1.5 KB | Global Terms of Service prompt. Gate for extension activation. |

---

### Webview (`src/webview/`)

| File | Lines | Size | Purpose |
|---|---|---|---|
| `DashboardApp.tsx` | ~100 | 4.3 KB | React entry point for the in-extension webview dashboard. |

---

## Dependency Map

### Production Dependencies (`dependencies`)

| Package | Version | Size in VSIX | Used By | WASM? |
|---|---|---|---|---|
| `tiktoken` | ^1.0.14 | **~12 MB** (encoders + WASM) | ContextTracker | **YES** |
| `ws` | ^8.19.0 | ~200 KB (bundled by esbuild) | CDPHandler | No |
| `react` | ^19.2.4 | ~50 KB | DashboardApp.tsx | No |
| `react-dom` | ^19.2.4 | ~5 MB (all CJS bundles) | DashboardApp.tsx | No |
| `@types/react` | ^19.2.14 | 0 (types only) | — | No |
| `@types/react-dom` | ^19.2.3 | 0 (types only) | — | No |
| `@types/ws` | ^8.18.1 | 0 (types only) | — | No |

### Dev Dependencies (`devDependencies`)

| Package | Version | Purpose |
|---|---|---|
| `@types/mocha` | ^10.0.10 | Test types |
| `@types/node` | ^20.10.0 | Node.js types |
| `@types/vscode` | ^1.85.0 | VS Code API types |
| `esbuild` | ^0.20.0 | Bundler |
| `typescript` | ^5.3.3 | Compiler |

### Critical Finding: `@types/*` in `dependencies`

`@types/react`, `@types/react-dom`, and `@types/ws` are listed in `dependencies` instead of `devDependencies`. These are TypeScript type definitions and should NEVER be in production dependencies. While they don't cause runtime issues, they add unnecessary weight to `npm install` in production and signal incorrect dependency management.

---

## Build Pipeline

### esbuild Configuration (3 Entry Points)

```
1. src/extension.ts → dist/extension.js (CJS, Node, externals: [vscode])
2. src/webview/DashboardApp.tsx → dist/webview/DashboardApp.js (IIFE, browser)
3. src/engine/inject/auto_accept.ts → dist/src/engine/inject/auto_accept.js (IIFE, browser)
```

### Production Flags

| Flag | Value | Impact |
|---|---|---|
| `minify` | `true` | Reduces bundle size |
| `drop` | `['console']` | **Strips ALL console.\* calls** — kills diagnostic output |
| `sourcemap` | `false` | No source maps in production |
| `format` | `cjs` | CommonJS output for Node.js extension host |

---

## VSIX Packaging Pipeline

### Packaging Command

```bash
node esbuild.config.mjs --production && npx @vscode/vsce package
```

### `.vscodeignore` Analysis

**Explicitly Excluded:**
- `src/**` — All TypeScript source
- `.vscode/**`, `.vscode-test/**`
- `**/*.ts`, `**/*.map` — TypeScript and source maps
- `.agents/knowledge/**` — Knowledge base
- `.agents/skills/auto_packager/**` — Packager skill
- `.agents/skills/swarm_orchestrator/**` — Swarm skill
- `.agents/skills/unrestricted_allow_list/**` — Allow list skill
- `.agents/workflows/**` — Workflow definitions
- `.agent/**` — Agent config
- `commander-dashboard/node_modules/**` — Dashboard deps
- `Example Repositories/**`
- Various temp/debug files

**NOT Excluded (ships in VSIX):**
- `.agents/skills/native_supersmooth_patcher/**` — Native patcher (~70 KB)
- `.agents/skills/ram_optimizer/**` — RAMMap64.exe (~400 KB)
- `.agents/scripts/dom_auditor.py` — DOM auditor
- `.agents/artifacts/swarm_dashboard.md` — Swarm dashboard
- `commander-dashboard/src/**` — Dashboard source (redundant with dist/)
- `commander-dashboard/dist/**` — Dashboard production build
- `commander-dashboard/package-lock.json` — 191 KB lockfile (unnecessary)
- `images/**` — Multiple duplicate banner/icon PNGs (~1.3 MB)
- `assets/**` — More image assets (~640 KB)

**Implicitly Excluded by `.gitignore` (via vsce defaults):**
- `node_modules/` — **THIS IS THE ROOT CAUSE OF THE FOOTER FAILURE**
- `dist/` — Wait, this is also in `.gitignore`! But it IS present in the VSIX because `.vscodeignore` doesn't exclude it. vsce's behavior here is nuanced: `.vscodeignore` takes precedence over `.gitignore`.

### VSIX Bloat Opportunities

| Item | Size | Recommendation |
|---|---|---|
| `commander-dashboard/src/**` | ~90 KB | Exclude — dist/ is sufficient |
| `commander-dashboard/package-lock.json` | 191 KB | Exclude — not needed at runtime |
| `commander-dashboard/error.log` | 2.7 KB | Exclude |
| `images/demo.png` | 488 KB | Consider compressing |
| `images/banner.png` + duplicates | 900 KB | Remove duplicates |
| `assets/banner - Copy.png` | 86 KB | Remove — it's a copy |
| `assets/icon - Copy.png` | 41 KB | Remove — it's a copy |

---

## Runtime Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                         VS Code Host                             │
│                                                                  │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────────────┐ │
│  │ StatusBar    │    │ PollingEngine│    │ SupervisorDaemonMgr  │ │
│  │ (4 items)   │    │ (loop timer) │    │ ├─ Python Daemon     │ │
│  └─────────────┘    └──────────────┘    │ └─ React Dashboard   │ │
│         │                  │             └──────────────────────┘ │
│         ▼                  ▼                                     │
│  ┌─────────────┐    ┌──────────────┐    ┌─────────────────────┐  │
│  │ StateManager│◄──►│ ContextTrack │    │ CDPHandler          │  │
│  │ (SQLite     │    │ (tiktoken)   │    │ (WebSocket to       │  │
│  │  proxy)     │    │ ⚠️ WASM dep  │    │  Chromium DevTools) │  │
│  └─────────────┘    └──────────────┘    └─────────────────────┘  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │ Swarm System: SwarmOrchestrator → HeadlessExecutor          │ │
│  │              SwarmPlanner      → LocalExecutor              │ │
│  │              ContractManager   → JulesExecutor              │ │
│  │              SwarmLockManager  → UiQueueProcessor           │ │
│  └─────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
         │                    │
         ▼                    ▼
┌──────────────────┐  ┌──────────────────┐
│ Python Supervisor │  │ React Dashboard  │
│ (port 5001)       │  │ (port 5173)      │
│ SQLite + REST API │  │ Vite dev server  │
└──────────────────┘  └──────────────────┘
```

---

## Network Ports Used

| Port | Protocol | Used By | Purpose |
|---|---|---|---|
| 5001 | HTTP | SupervisorDaemonManager → Python | Stats, telemetry, config sync, dispatch queue |
| 5002 | HTTP | (Dev mode variant of 5001) | Same as 5001 but for development |
| 5003 | HTTP | HandoffProtocol webhook listener | Yield confirmation from AI agent |
| 5173 | HTTP | React Vite dev server | Swarm Commander Dashboard |
| 5174 | HTTP | (Dev mode variant of 5173) | Same as 5173 but for development |
| 9000-9003 | WebSocket | CDPHandler | Chrome DevTools Protocol |
| 9222 | WebSocket | CDPHandler (fallback) | Standard CDP port |
| 9229 | WebSocket | CDPHandler (fallback) | Node.js debugger port |
| 5858 | WebSocket | CDPHandler (fallback) | Legacy Node.js debug port |

---

## Filesystem Paths Used

| Path | Purpose |
|---|---|
| `~/.gemini/antigravity/` | Global brain root |
| `~/.gemini/antigravity/brain/` | Conversation data |
| `~/.gemini/antigravity/lineage_meta/` | Thread lineage metadata |
| `~/.gemini/antigravity/lineage_meta/summaries/` | Archived handoff summaries |
| `~/.gemini/antigravity/active_sessions/` | Agent heartbeat files |
| `~/.gemini/antigravity/tmp/` | Temporary artifacts (auto-purged) |
| `[workspace]/.antigravity/` | Workspace-level runtime data |
| `[workspace]/.antigravity/gemini_sync/` | SyncEngine mirror |
| `[workspace]/.antigravity/contracts/` | Active swarm contracts |
| `[workspace]/.antigravity/swarm_locks.json` | File mutex locks |
| `[workspace]/.antigravity/swarm.js` | Provisioned CLI script |
