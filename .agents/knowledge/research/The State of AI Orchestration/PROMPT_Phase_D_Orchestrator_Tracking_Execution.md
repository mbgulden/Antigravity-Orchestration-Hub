# EXECUTION PROMPT: Phase D — Orchestrator Tracking & Evaluation

> **Source Blueprint:** [15_Phase_D_Orchestrator_Tracking_and_Evaluation.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/15_Phase_D_Orchestrator_Tracking_and_Evaluation.md)

---

## Objective

You are executing **Phase D** of the Antigravity Architecture Freeze. The goal is to overhaul the system's observability layer, transitioning from a chaotic global "Mega Stream" to **Strict ID-Based Telemetry**. 

Because the Antigravity Hub manages hybrid compute (Local Windows native, GitHub Jules Cloud VMs, and future local Open-Source PyTorch/vLLM instances), state continuity must be universally legible. We must establish a standardized communication schema that entirely decouples orchestration state from specific LLM API provider payloads.

---

## Architectural Context

### The Problem: The "Mega Stream"
Currently, if 15 Swarm threads are operating simultaneously, their logs and execution states are interweaved randomly in the dashboard based purely on timestamps. If an error occurs, it is nearly impossible for the operator (or an autopsy mechanism) to piece together the exact lineage of the localized failure.

Furthermore, state objects are currently tied to provider-specific schemas (e.g., passing raw OpenAI or Gemini message objects around). This makes swapping in Open-Source models incredibly brittle.

### The Solution: Session "Panes" & Legacy Decoupling
1. **Isolated Telemetry:** The UI and underlying `SessionTracker` must transition to track execution *by ID*. The data visualizer must surface isolated "Panes" for a given `Session ID` (e.g., `cfdbbf88-73d5-...` or `Jules-Scout-94`). 
2. **Standardized State Protocol:** All models must communicate state through a rigid, unified JSON graph node schema. The Orchestrator's state reducer should never have to parse different schemas depending on whether a Cloud Datacenter or a local Llama-3 instance is fulfilling the contract.

---

## What You Must Build

### Step 1: `StandardStateSchema.ts` (The Unified Protocol)

Create: **`src/engine/StandardStateSchema.ts`**

Define the rigid schema that all models—regardless of provider—must compile into before returning to the Orchestrator. 

```typescript
export interface StandardStateMessage {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string;
    toolCalls?: StandardToolCall[];
    timestamp: number;
}

export interface ExecutionNodeState {
    executionId: string;         // e.g., 'Jules-Scout-94'
    parentConversationId: string; // The root local Antigravity Conversation ID
    providerIdentity: string;     // 'gemini-1.5-pro', 'jules-cloud', 'ollama-llama3'
    messages: StandardStateMessage[];
    status: 'pending' | 'running' | 'halted' | 'resolved';
}
```

Every Executor (`LocalExecutor`, `JulesExecutor`, `HeadlessExecutor`) must normalize their proprietary API responses into this `ExecutionNodeState` before passing it back to the `SessionTracker`.

### Step 2: `TelemetryRouter.ts` (ID-Based Logging)

Create: **`src/loggers/TelemetryRouter.ts`**

Replace the global `console.log` and raw file appends that feed the dashboard. This class receives structured events and groups them by `Session ID`.

```typescript
export class TelemetryRouter {
    // Routes a telemetry event to a specific execution pane logfile
    public static routeEvent(executionId: string, event: TelemetryEvent): void;
    
    // Aggregates critical threshold errors to bubble up to the main operator pane
    public static bubbleCritical(executionId: string, error: string): void;
}
```

### Step 3: Refactor the Dashboard / Workspace Logs

In `.system_generated/logs/` (and the `DashboardWebview`), eliminate the single massive text file.
- Update tracking to create directories or segmented files based on the native Conversation ID.
- Ensure that when Jules returns a datastream, Antigravity uses the ID to verify context lineage and logs it correctly into that specific ID's stream bucket.

### Step 4: Refactor Executors to Enforce Symmetry

In **`JulesExecutor.ts`**:
When Jules is spawned, hardcode the parameter that forces Jules to identify itself with its assigned `executionId`. When Jules writes artifacts or streams logs, they MUST be prefixed or bundled with that ID.

---

## Hard Constraints

1. **Freeze Mandate is active.**
2. **No Provider lock-in.** The `StandardStateSchema` must map directly to OpenAI standard formats as the lowest common denominator, but remain completely owned by the Antigravity codebase.
3. **No GUI heavy lifting.** For the Dashboard, simply updating the Markdown log structure (e.g., `dashboard.md` grouped by Headers/IDs instead of chronologically) is sufficient. We are focusing on backend structure, not React webviews.
4. **Log Retention/Cleanup.** When a Wipe-and-Restart happens (Phase C2), the associated telemetry log for that specific failed execution loop must be archived or marked defunct clearly. 

---

## Verification Plan

1. **Compile clean:** `npm run compile` — zero errors.
2. **Unit test** (`src/test/StandardStateSchema.test.ts`):
   - Mocks a Gemini payload and a standard API payload.
   - Both successfully parse down into a valid `ExecutionNodeState` without loss of required state.
3. **Integration Test:**
   - Launch two concurrent Swarm threads (e.g., one Local, one Jules).
   - Emit telemetry events from both simultaneously.
   - Verify that `TelemetryRouter` segregates the streams perfectly into two distinct execution logs.
   - Verify the global Mega Stream no longer merges their standard info logs (only explicitly bubbled critical errors).

---

## Success Criteria

- The "Mega Stream" is dead.
- All telemetry and conversational state paths are 100% deterministic and grouped directly by local Conversation ID.
- The Orchestration core is fully insulated from physical API logic, cementing the foundation for seamlessly slotting in high-powered Open-Source local models without touching orchestration code.
