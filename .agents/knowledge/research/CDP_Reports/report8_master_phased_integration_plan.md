# Report 8: Master Phased Integration Plan

## Current State Assessment
The Antigravity Orchestration Hub is approximately **70% functional**. The core infrastructure exists but key integration points are disconnected. Here is what works vs. what doesn't:

| Component | Status | Gap |
|:---|:---|:---|
| CDP Handler | ✅ Connected | Fully functional, auto-reconnects |
| Auto-Accept Payload | ✅ Injecting | Click loop, thought streaming, stats collection all working |
| Supervisor Daemon (Python) | ⚠️ Partial | Spawns but crashes without `supervisor_daemon.py` dependencies |
| Commander Dashboard (React) | ✅ Fixed | Static server now serves pre-built dist on port 5174 |
| Dashboard ↔ Daemon SSE | ⚠️ Disconnected | Dashboard connects to Daemon API, but Daemon isn't always alive |
| SwarmPlanner (Gemini API) | ⚠️ Limited | Works but requires Gemini API key (user lacks API credits) |
| SwarmOrchestrator routing | ✅ Built | Routes to Headless, Local, Jules, and UI executors |
| Local AI Executor | ⚠️ Stub | `LocalExecutor.ts` exists but has no Ollama/vLLM integration |
| Jules Executor | ⚠️ Stub | `JulesExecutor.ts` exists but needs GitHub PAT and CLI integration |
| Orchestrator Brain | ❌ Missing | No persistent orchestrator agent loop exists yet |
| Mobile Access | ❌ Missing | No Tailscale/tunnel exposure configured |
| Model Router | ❌ Missing | No smart routing between local/cloud models |

---

## The 5 Phases

### Phase 1: "Stabilize the Daemon" (Foundation)
Make the Python Supervisor Daemon rock-solid so the Dashboard always has a live backend.

### Phase 2: "Local Brain Integration" (Orchestrator Intelligence)
Connect the self-hosted Qwen3/DeepSeek models to the SwarmPlanner, replacing the Gemini API dependency.

### Phase 3: "Orchestrator Agent Loop" (Autonomous Monitoring)
Build the persistent Orchestrator agent that watches artifacts, polls status, and dispatches nudges.

### Phase 4: "Mobile & Remote Access" (Phone Control)
Expose the Dashboard and Orchestrator API via Tailscale Funnel for phone-based interaction.

### Phase 5: "OpenClaw & Advanced Routing" (Full Autonomy)
Integrate OpenClaw as the external messaging gateway and implement smart model routing.

---

## Phase 1: Stabilize the Daemon

**Goal**: Ensure the Python Supervisor Daemon boots reliably every time the extension activates, and the Dashboard always has live data.

**Duration**: 1-2 days

### Files to Modify/Create

| Action | File | What Changes |
|:---|:---|:---|
| AUDIT | `.agents/skills/swarm_orchestrator/supervisor_daemon.py` | Verify all Python dependencies are available, add graceful error handling for missing packages |
| MODIFY | `src/engine/SupervisorDaemonManager.ts` | Add health-check ping loop: every 10s, HTTP GET to `localhost:5001/api/health`. If 3 consecutive failures, restart the daemon. Log stderr output to the Antigravity.exe Output Channel for diagnostics |
| MODIFY | `commander-dashboard/src/App.tsx` | Add a visible "Backend Status" indicator with reconnection logic. Currently `isBackendLive` is set but the SSE reconnection is a single `setTimeout(5000)` — needs exponential backoff |
| CREATE | `.agents/skills/swarm_orchestrator/requirements.txt` | Pin all Python dependencies so `pip install -r requirements.txt` works on any machine |
| MODIFY | `package.json` | Add a `"daemon:setup"` script that runs `pip install -r .agents/skills/swarm_orchestrator/requirements.txt` |

### Key Functions/Code References
- `SupervisorDaemonManager.spawnPythonDaemon()` (line 21-41) — add health check interval
- `App.tsx` SSE reconnection (line 132-136) — replace with exponential backoff
- `SupervisorDaemonManager.dispose()` — ensure graceful shutdown of health check timer

---

## Phase 2: Local Brain Integration

**Goal**: Replace the Gemini API dependency in `SwarmPlanner.ts` with a local model endpoint, so megaprompt decomposition works without API credits.

**Duration**: 1-2 days

### Files to Modify/Create

| Action | File | What Changes |
|:---|:---|:---|
| CREATE | `src/engine/ModelRouter.ts` | New file. Implements an OpenAI-compatible client that routes requests to local Ollama/vLLM endpoints (`http://localhost:11434/v1/chat/completions` or `http://gpu-server:8000/v1/chat/completions`). Falls back to Gemini API if local is unavailable. |
| MODIFY | `src/engine/SwarmPlanner.ts` | Replace `_decomposePromptWithGemini()` with a call to `ModelRouter.chat()`. The system prompt stays identical. Only the transport layer changes. |
| MODIFY | `src/engine/LocalExecutor.ts` | Implement actual execution logic: call local Ollama endpoint for simple code generation tasks, write results to workspace files |
| ADD | Antigravity.exe Settings (`package.json` contributes.configuration) | Add `autoContinue.localModelEndpoint` setting (default: `http://localhost:11434`) and `autoContinue.localModelName` setting (default: `qwen3-coder-32b`) |

### Key Functions/Code References
- `SwarmPlanner._decomposePromptWithGemini()` (line 30-146) — replace HTTPS call with ModelRouter
- `LocalExecutor.execute()` — currently a stub, needs full implementation
- New `ModelRouter.chat(systemPrompt, userPrompt, options)` — OpenAI-compatible wrapper

### ModelRouter.ts Architecture
```typescript
export class ModelRouter {
  private _localEndpoint: string;
  private _localModel: string;
  private _geminiApiKey: string | undefined;

  /** Try local first, fall back to Gemini API */
  async chat(system: string, user: string): Promise<string> {
    try {
      return await this._callLocal(system, user);
    } catch {
      if (this._geminiApiKey) return await this._callGemini(system, user);
      throw new Error('No model available');
    }
  }
}
```

---

## Phase 3: Orchestrator Agent Loop

**Goal**: Build the persistent, autonomous Orchestrator that monitors worker status and dispatches nudges according to the Tier 1/2/3 strategy from Report 7.

**Duration**: 3-5 days

### Files to Modify/Create

| Action | File | What Changes |
|:---|:---|:---|
| CREATE | `src/engine/OrchestratorAgent.ts` | The core autonomous loop. Runs on a 60-second interval. Reads artifact files, evaluates status via ModelRouter, decides whether to nudge or stay silent. Implements the Tiered Memory architecture. |
| CREATE | `src/engine/OrchestratorState.ts` | Manages the `orchestrator_state.json` checkpoint file. Provides `save()`, `load()`, and `update()` methods for persistent state across restarts. |
| MODIFY | `src/engine/CDPHandler.ts` | Add a new method `getVisibleConversation(maxChars: number): Promise<string>` that calls `window.__autoAcceptGetVisibleConversationText()` for Tier 2 monitoring |
| MODIFY | `src/extension.ts` | Instantiate `OrchestratorAgent` and wire it into the activation lifecycle. Pass references to `CDPHandler`, `ModelRouter`, and `SwarmOrchestrator` |
| MODIFY | `commander-dashboard/src/App.tsx` | Add an "Orchestrator Status" panel showing the current tier, last action, and pending decisions |
| CREATE | `commander-dashboard/src/components/OrchestratorPanel.tsx` | New React component displaying orchestrator state, active tier, and nudge history |

### Key Functions/Code References
- New `OrchestratorAgent.tick()` — the main 60-second loop
- New `OrchestratorAgent.evaluateArtifacts()` — reads walkthrough.md, task.md
- New `OrchestratorAgent.pollWorkerStatus()` — Tier 2 compressed status check
- `CDPHandler.executeGlobalScript()` (line 125-135) — used for Tier 2 conversation scraping
- `SwarmOrchestrator.dispatchHeadlessMegaprompt()` (line 55-63) — used for dispatching nudges

### OrchestratorAgent.ts Core Loop
```typescript
export class OrchestratorAgent {
  private _tier: 1 | 2 | 3 = 1;
  private _intervalId?: NodeJS.Timeout;

  start() {
    this._intervalId = setInterval(() => this.tick(), 60000);
  }

  private async tick() {
    const state = this._stateManager.load();

    if (this._tier === 1) {
      // Read only file artifacts
      const artifacts = await this.scanArtifactDirectory();
      const evaluation = await this._modelRouter.chat(
        EVALUATOR_SYSTEM_PROMPT,
        JSON.stringify(artifacts)
      );
      if (evaluation.includes('drifting')) this._tier = 2;
    }

    if (this._tier === 2) {
      // Poll compressed conversation
      const snippet = await this._cdpHandler.getVisibleConversation(4000);
      const status = await this._modelRouter.chat(STATUS_EXTRACTOR_PROMPT, snippet);
      if (status.includes('error')) this._consecutiveErrors++;
      if (this._consecutiveErrors >= 3) this._tier = 3;
    }
  }
}
```

---

## Phase 4: Mobile & Remote Access

**Goal**: Expose the Commander Dashboard and Orchestrator API so you can control everything from your phone.

**Duration**: 1 day

### Files to Modify/Create

| Action | File | What Changes |
|:---|:---|:---|
| MODIFY | `commander-dashboard/src/App.tsx` | Add PWA manifest (`manifest.json`) and service worker for offline-capable mobile experience. Add responsive CSS breakpoints for phone screens. |
| CREATE | `commander-dashboard/public/manifest.json` | PWA manifest with app name, icons, theme color, start_url |
| CREATE | `commander-dashboard/public/sw.js` | Basic service worker for caching static assets |
| MODIFY | `commander-dashboard/src/App.css` | Add `@media (max-width: 768px)` responsive rules for the dashboard panels |
| CREATE | `scripts/expose-tunnel.ps1` | PowerShell script that runs `tailscale funnel 5174` and `tailscale funnel 5001` to expose both the Dashboard and the Daemon API |

### Key Functions/Code References
- `SupervisorDaemonManager.startStaticServer()` — already listens on `localhost:5174`, Tailscale Funnel will proxy this
- Dashboard `API_BASE` constant (App.tsx line 30) — needs to support relative URLs for tunnel access
- All REST endpoints in the Supervisor Daemon — ensure CORS headers allow the tunnel domain

---

## Phase 5: OpenClaw & Advanced Routing

**Goal**: Integrate OpenClaw as the external messaging gateway and implement smart model routing between local and cloud models.

**Duration**: 5-7 days

### Files to Modify/Create

| Action | File | What Changes |
|:---|:---|:---|
| MODIFY | `src/engine/ModelRouter.ts` | Add complexity scoring: analyze prompt length, keyword detection, and task type to route between fast model (Qwen3) and deep model (DeepSeek) |
| CREATE | `src/engine/OpenClawBridge.ts` | Bridge that connects to an OpenClaw Gateway instance. Receives messages from OpenClaw (phone/Telegram/WhatsApp) and translates them into Orchestrator commands |
| MODIFY | `src/engine/OrchestratorAgent.ts` | Add OpenClaw message queue consumption. Process incoming messages from the bridge and treat them as Tier 0 human directives |
| CREATE | `docker-compose.openclaw.yml` | Docker Compose file for deploying OpenClaw Gateway + Ollama + vLLM on the GPU server |
| MODIFY | `commander-dashboard/src/components/SettingsModal.tsx` | Add OpenClaw configuration panel (gateway URL, channel settings) |

### Key Functions/Code References
- `ModelRouter.chat()` — add complexity scoring before routing
- New `OpenClawBridge.onMessage(msg)` — incoming message handler
- New `OpenClawBridge.sendStatus(status)` — push status updates back to phone
- `OrchestratorAgent.tick()` — integrate message queue check

---

## Phase Dependency Graph

```
Phase 1 (Daemon Stability)
    │
    ├──► Phase 2 (Local Brain)
    │        │
    │        ├──► Phase 3 (Orchestrator Loop)
    │        │        │
    │        │        ├──► Phase 4 (Mobile Access)
    │        │        │
    │        │        └──► Phase 5 (OpenClaw)
    │        │
    │        └──► Phase 4 (can run in parallel with Phase 3)
    │
    └──► Phase 4 (basic mobile works without Orchestrator)
```

**Phases 1 & 2 are sequential prerequisites. Phases 3, 4, and 5 can be partially parallelized.**
