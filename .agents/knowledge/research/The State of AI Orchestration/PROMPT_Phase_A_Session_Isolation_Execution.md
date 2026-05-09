# EXECUTION PROMPT: Phase A — Session Isolation & ID-Based State Tracking

> **Source Blueprint:** [12_Phase_A_Architecture_Freeze_and_Intervention.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/12_Phase_A_Architecture_Freeze_and_Intervention.md)

---

## Objective

You are executing **Phase A ("Organizing the Flow")** of the Antigravity Architecture Freeze. The goal is to pivot the orchestration engine away from conversational routing to **strict, ID-based state tracking** with session isolation and structured diagnostic payloads. This is engine-internal refactoring — **no new features, UI tabs, CLI tools, or LLM API integrations are permitted** (Freeze Mandate).

---

## Architectural Context

The Antigravity Orchestration Hub is a TypeScript VS Code extension. The core engine lives in:

| File | Role |
|---|---|
| [`OrchestratorAgent.ts`](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/OrchestratorAgent.ts) | Background 60s tick loop — detects stalls, triggers interventions |
| [`SwarmOrchestrator.ts`](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/SwarmOrchestrator.ts) | Decomposes megaprompts into contracts, routes to executors |
| [`ContractManager.ts`](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/ContractManager.ts) | Creates/reads/deletes per-agent contract JSON files (`AgentContract` interface) |
| [`StateManager.ts`](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/state/StateManager.ts) | Global state persistence via Supervisor Daemon SQLite proxy |
| [`BudgetManager.ts`](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/BudgetManager.ts) | Per-thread token budget tracking |
| [`ContextTracker.ts`](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/ContextTracker.ts) | Estimates context window token usage |

### Current Problems This Solves

1. **No session isolation.** When `Session 12` fails, the orchestrator reads global logs polluted with cross-talk from all active sessions. Diagnostics are unreliable.
2. **Conversational nudges.** The `OrchestratorAgent.tick()` method currently injects natural-language "nudge" prompts via CDP when it detects stalls (line 65). As proven by Harrison Chase's research, this cements failure patterns by adding more tokens to a collapsed probability distribution.
3. **No structured failure state.** When intervention triggers, the system passes raw conversational context instead of a structured JSON reducer payload.

---

## What You Must Build

### 1. `SessionState` Interface & `SessionTracker` Module

Create a new file: **`src/engine/SessionTracker.ts`**

Define a strict `SessionState` interface following the LangGraph Reducer pattern:

```typescript
export interface SessionState {
  sessionId: string;           // UUID, generated at task init
  contractThreadId: string;    // Links back to AgentContract.threadId
  agentRole: string;           // e.g., "UI-REFACTOR", "SEC-OPS-AUDITOR"
  status: 'active' | 'stalled' | 'intervention' | 'completed' | 'failed';
  
  // Execution trace (append-only log of discrete actions)
  actionLog: SessionAction[];
  
  // Reducer snapshot — the structured diagnostic payload
  reducerState: {
    lastAction: string;        // e.g., "read_file", "run_command"
    lastTarget: string;        // e.g., "src/engine/SyncEngine.ts"
    errorType: string | null;  // e.g., "ENOENT", "TIMEOUT", "TYPE_ERROR"
    errorMessage: string | null;
    attemptCount: number;      // How many times the same action was retried
    stallTicks: number;        // Consecutive OrchestratorAgent ticks with no progress
    tokensBurned: number;      // Total tokens consumed in this session
  };

  // Timestamps
  createdAt: number;
  updatedAt: number;
  resolvedAt: number | null;
}

export interface SessionAction {
  tick: number;                // Monotonic tick counter within this session
  timestamp: number;
  action: string;              // e.g., "read_file", "edit_file", "run_command"
  target: string;              // File or command target
  result: 'success' | 'error';
  errorDetail?: string;
}
```

The `SessionTracker` class must implement:

- **`createSession(contract: AgentContract): SessionState`** — Generates a UUID `sessionId`, initializes a clean state, and stores it in a Map keyed by `sessionId`.
- **`recordAction(sessionId: string, action: SessionAction): void`** — Appends to the `actionLog` and updates the `reducerState` snapshot. If the same `action + target` repeats with `result: 'error'`, increment `attemptCount`.
- **`markStalled(sessionId: string): void`** — Increments `reducerState.stallTicks` and transitions `status` to `'stalled'` when the threshold is met (≥ 2 ticks).
- **`triggerIntervention(sessionId: string): SessionState`** — Freezes the session, transitions `status` to `'intervention'`, and returns the complete `SessionState` object as the structured diagnostic payload.
- **`resolveSession(sessionId: string, outcome: 'completed' | 'failed'): void`** — Sets `resolvedAt`, updates `status`.
- **`getSession(sessionId: string): SessionState | null`** — Direct lookup.
- **`getSessionByThread(threadId: string): SessionState | null`** — Lookup by `contractThreadId`.
- **`getAllActiveSessions(): SessionState[]`** — Returns all sessions with `status === 'active' || status === 'stalled'`.

Persist sessions to disk at `/.antigravity/sessions/{sessionId}.json` (same pattern as `ContractManager` uses for contracts).

### 2. Refactor `OrchestratorAgent.ts` — Eliminate Conversational Nudges

The current `tick()` method on lines 49-75 must be refactored:

**Remove the nudge injection** on line 65:
```typescript
// DELETE THIS — it cements failure by bloating context
await this._cdpHandler.injectPrompt(`You seem to have completed the task but forgot to yield!...`);
```

**Replace with deterministic, silent intervention:**
- When a stall is detected (≥ 2 consecutive ticks), call `sessionTracker.markStalled(sessionId)`.
- When the stall threshold demands intervention, call `sessionTracker.triggerIntervention(sessionId)` to get the structured `SessionState`.
- Pass that `SessionState` JSON to the intervention handler (either the Intervention Persona or the Supervisor Daemon at `http://127.0.0.1:5001/api/intervention`). **Do not inject natural language into the agent's context window.**
- The `triggerWipeAndRestart()` method remains valid as the hard-reset path, but it must now receive the `SessionState` payload so the fresh conversation starts with structured context, not a conversational nudge.

### 3. Wire Session Lifecycle into `SwarmOrchestrator.ts`

In `spawnDelegatesFromContracts()`, after calling `this._contractManager.createContract(contract)`, also call `this._sessionTracker.createSession(contract)` to initialize the session state.

When a contract is resolved (agent signals completion), call `this._sessionTracker.resolveSession(sessionId, 'completed')`.

### 4. Expose Session Diagnostics to the Supervisor Daemon

Add a new **POST** endpoint hook: when intervention triggers, the `OrchestratorAgent` must POST the frozen `SessionState` JSON to `http://127.0.0.1:5001/api/sessions/{sessionId}/intervention`. This replaces the current pattern of reading global logs. The Daemon (or a human operator) can then inspect the exact sequence of inputs and outputs for that specific session without cross-talk.

---

## Hard Constraints

1. **Freeze Mandate is active.** No new UI tabs, React components, CLI tools, or LLM API integrations. This is strictly engine-internal refactoring.
2. **BudgetManager must be respected.** The `SessionTracker` must read `tokensBurned` from the existing `BudgetManager.getThreadUsage()` — do not duplicate token tracking logic.
3. **File size limit: < 400 lines per file** (ideally < 280). If `SessionTracker.ts` grows beyond this, split into `SessionTracker.ts` (class) and `SessionTypes.ts` (interfaces).
4. **Strict TypeScript typing.** All variables and function signatures must have explicit types. No `any` except where interfacing with untyped daemon responses.
5. **JSDoc on all exported functions.**
6. **No empty catch blocks.** All errors must be logged with `[SessionTracker]` prefix and contextual detail.
7. **Do not modify `CDPHandler.ts` internals** — the WebSocket backdoor on port 5005 is stable and must not be touched.
8. **Do not rewrite `package.json` dependencies** without explicit human approval.

---

## Verification Plan

After implementation:

1. **Compile clean:** `npm run compile` must exit with zero errors.
2. **Package:** `npx @vscode/vsce package --no-dependencies --skip-license` must produce a valid `.vsix`.
3. **Unit test:** Create `src/test/SessionTracker.test.ts` that verifies:
   - Session creation from an `AgentContract` produces a valid `SessionState`.
   - `recordAction()` correctly updates `reducerState` and increments `attemptCount` on repeated errors.
   - `markStalled()` transitions status after threshold.
   - `triggerIntervention()` returns a frozen, complete state payload.
   - `resolveSession()` sets `resolvedAt` and final status.
4. **Manual verification:** Start the extension, trigger a swarm dispatch, and confirm sessions are written to `.antigravity/sessions/` as JSON files.

---

## Success Criteria

When this prompt is fully executed:

- Every task spawned by the Swarm has a unique `Session ID` with an isolated execution trace.
- If `Session 12` fails, the orchestrator retrieves **exactly** the state array for `12` — a structured JSON object, not a raw chat transcript.
- **Zero conversational nudges remain** in `OrchestratorAgent.ts`. Stalls trigger silent, deterministic intervention with structured state handoff.
- The Supervisor Daemon receives clean `SessionState` payloads for human or secondary-model inspection without global cross-talk.
