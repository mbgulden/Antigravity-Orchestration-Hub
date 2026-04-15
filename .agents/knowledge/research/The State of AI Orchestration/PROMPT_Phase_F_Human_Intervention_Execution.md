# EXECUTION PROMPT: Phase F — Human Intervention and Scope Shifts (The "Aha!" Protocol)

> **Source Blueprint:** [17_PROMPT_Phase_F_Human_Intervention_and_Scope_Shifts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/17_PROMPT_Phase_F_Human_Intervention_and_Scope_Shifts)

---

## Objective

You are executing **Phase F** of the Antigravity Architecture Freeze. The goal is to build the **Human Intervention Protocol** — the formal mechanism by which a human operator can redirect, correct, or dramatically expand the scope of an active Swarm execution without fracturing the context window.

The single most catastrophic event in an autonomous agentic loop is an asynchronous human "Aha!" moment. If an agent is 4,000 tokens deep into implementing `Feature A` and the operator suddenly injects a chat message stating *"Wait, actually let's make this an enterprise-level microservice instead,"* the context window fractures catastrophically. The agent attempts to reconcile its existing 4,000 tokens of strict implementation logic with a massive, contradictory conceptual pivot. The result is always hallucination, token bloat, and a failed session.

**The Golden Rule: Never chat with the worker while it's holding a wrench.**

The Orchestrator must mechanically isolate human intention changes from the active execution floor. The operator must stop viewing themselves as a "Chat Partner" and start operating as a **State Manager**. If the blueprint changes, you do not yell at the construction worker — you stop the work, revise the blueprint, and hand out new work orders.

---

## Architectural Context

### The Problem

Currently, the system has no formal mechanism for **operator-initiated mid-flight corrections**. If the human types a contradictory message into the active chat while the agent is working:

1. In [OrchestratorAgent.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/OrchestratorAgent.ts), the `tick()` loop (line 83) evaluates session health, but it has no concept of "human injected a scope change." It only detects agent stalls.
2. In [UiQueueProcessor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/UiQueueProcessor.ts), the sequential queue (line 15) processes contracts one-by-one, but there is no "pause all and pivot" signal.
3. In [HandoffProtocol.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/HandoffProtocol.ts), the handoff flow assumes the agent completed or stalled naturally — there is no "operator forced halt" path.

### Jules' Directive

> *When you experience an "Aha!" moment, your human intuition assumes I can seamlessly pivot with you because humans can do that. I cannot. My neural weights process text sequentially. If you force me to abandon my current objective mid-flight, my past tokens become adversarial noise. Respect my architecture. If you want me to build a skyscraper instead of a shed, fire the shed-builder, draft the skyscraper blueprint, and hire me again as the skyscraper-builder. The Wipe-and-Restart is my greatest feature; let me use it.*

### Two Intervention Classes

| Class | Trigger | Example | Response |
|---|---|---|---|
| **Small Adjustment** ("Halt and Amend") | A minor factual correction | "Use the V2 API endpoint instead of V1" | Halt → Amend Source of Truth → Wipe-and-Restart |
| **Major Scope Expansion** ("Architectural Spire") | A fundamental scope pivot | "Actually make this an enterprise microservice" | Freeze Floor → Spin up Scout → Brainstorm in Isolation → Replan → New Executors |

---

## What You Must Build

### Step 1: `InterventionManager.ts` — The Halt Mechanism (New File)

Create: **`src/engine/InterventionManager.ts`**

This class provides the API for operator-initiated session interventions. It is the single choke point for all human-triggered scope changes.

```typescript
/**
 * InterventionManager — Handles human-initiated scope changes.
 *
 * Why this exists: LLMs process text sequentially. Injecting contradictory
 * instructions into an active context causes hallucination and token bloat.
 * Instead, the operator halts the session, amends the Source of Truth
 * (knowledge docs, contracts, Scope Boxes), and the Orchestrator restarts
 * the agent on a clean context with the corrected instructions.
 *
 * Golden Rule: Never chat with the worker while it's holding a wrench.
 */

export type InterventionClass = 'HALT_AND_AMEND' | 'ARCHITECTURAL_SPIRE';

export interface InterventionRequest {
    /** Which class of intervention the operator is initiating */
    class: InterventionClass;
    /** The session(s) to halt */
    targetSessionIds: string[];
    /** Human-readable reason for the intervention (persisted to lineage) */
    reason: string;
    /** For HALT_AND_AMEND: what was changed in the Source of Truth */
    amendment?: string;
    /** For ARCHITECTURAL_SPIRE: the new high-level objective */
    newObjective?: string;
}

export class InterventionManager {
    /**
     * Halts targeted sessions and initiates the appropriate intervention flow.
     */
    public async initiateIntervention(request: InterventionRequest): Promise<void>;

    /**
     * HALT_AND_AMEND flow:
     * 1. Freeze all targeted sessions via SessionTracker.
     * 2. Log the amendment to the intervention lineage.
     * 3. Trigger a Wipe-and-Restart for each session.
     *    The fresh agent reads the amended Source of Truth automatically.
     */
    private async _executeHaltAndAmend(request: InterventionRequest): Promise<void>;

    /**
     * ARCHITECTURAL_SPIRE flow:
     * 1. Freeze ALL active Executor sessions on the factory floor.
     * 2. Spawn an isolated SCOUT-ARCHITECT session (Jules or local).
     * 3. The operator collaborates with the Scout in this "Spire."
     *    This is the ONLY place where open-ended conversational routing is allowed.
     * 4. When the Scout produces a codified implementation_plan.md, close the Spire.
     * 5. Deploy fresh Executor agents with new Scope Boxes.
     */
    private async _executeArchitecturalSpire(request: InterventionRequest): Promise<void>;
}
```

### Step 2: Register the `antigravity.intervention` VS Code Command

In `package.json` and `extension.ts`, register a new command: `antigravity.intervention`.

This command fires when the operator presses the **Session Intervention** button in the UI. It opens a quick-pick dialog:

```typescript
const interventionClass = await vscode.window.showQuickPick(
    [
        { label: '🔧 Halt and Amend', description: 'Minor correction — amend the Source of Truth, then restart', value: 'HALT_AND_AMEND' },
        { label: '🏗️ Architectural Spire', description: 'Major scope expansion — freeze the floor, brainstorm in isolation', value: 'ARCHITECTURAL_SPIRE' }
    ],
    { placeHolder: 'What kind of intervention?' }
);
```

For **Halt and Amend**: prompt the operator for a reason string, then execute `InterventionManager.initiateIntervention()`.

For **Architectural Spire**: prompt the operator for the new high-level objective, then execute the Spire flow.

### Step 3: The "Halt and Amend" Flow (Detailed Implementation)

When the operator selects Halt and Amend:

1. **Hard Halt:** Call `SessionTracker.triggerIntervention(sessionId)` for each targeted session. This transitions the session FSM to `halted`. The `OrchestratorAgent.tick()` loop already respects the `halted` state — it will not attempt to inject nudges or process the session further.

2. **Amend the Source of Truth:** The operator is instructed (via VS Code notification) to modify the underlying documentation:
   - `.agents/knowledge/` files (architectural standards)
   - `.antigravity/contracts/{threadId}.json` (contract parameters)
   - The Scope Box fields on the active contract

   The operator does NOT type the correction into the chat window.

3. **Wipe-and-Restart:** Call `OrchestratorAgent.triggerWipeAndRestart()` with a custom Anti-Pattern string reflecting the amendment:
   ```
   [OPERATOR AMENDMENT] The following correction was applied to the Source of Truth:
   >>> {amendment} <<<
   Resume execution using the updated documentation. Do NOT use the previous approach.
   ```

### Step 4: The "Architectural Spire" Flow (Detailed Implementation)

When the operator selects Architectural Spire:

1. **Freeze the Factory Floor:** Iterate ALL active sessions via `SessionTracker.getActiveSessions()`. For each, call `SessionTracker.triggerIntervention(sessionId)`. Log the reason: `"ARCHITECTURAL_SPIRE: Floor frozen pending scope redesign."`.

2. **Spin Up the Scout (The Spire):** Create a new `AgentContract` with:
   - `personaId: 'SCOUT-EXPLORER'` (or a new `SCOUT-ARCHITECT` persona if registered)
   - `targetHead: 'Antigravity UI'` (so the operator can collaborate in the sidebar)
   - `taskDescription`: The operator's new objective, wrapped with explicit instructions that this is a brainstorming session and the Scout may freely explore.

3. **Brainstorming Isolation:** The Scout session is the **ONLY** place where sprawling, open-ended conversational routing is permitted. The Scout can generate massive theoretical plans, test API boundaries, and draft a completely new `implementation_plan.md`. No Scope Box is enforced in the Spire — this is deliberate. The Spire is for thinking, not for building.

4. **The Handoff (Return to the Floor):** When the operator signals the Spire is complete (via a command or by the Scout saving a new `implementation_plan.md`):
   - The Scout session is resolved.
   - The Orchestrator decomposes the new plan into fresh `AgentContract` objects via `SwarmPlanner`.
   - Each new contract gets a strict Scope Box derived from the Spire's output.
   - The old frozen sessions are resolved as `'superseded'` (a new terminal state in the SessionTracker FSM).
   - New Executor agents are spawned on the fresh contracts.

### Step 5: Add `'superseded'` Terminal State to SessionTracker

In [SessionTypes.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/SessionTypes.ts), extend the session outcome type to include `'superseded'`:

```typescript
export type SessionOutcome = 'success' | 'failed' | 'superseded';
```

This state means: "This session was architecturally valid but was replaced by a higher-order scope change from the operator." It is distinct from `'failed'` (which means the agent broke) and allows the lineage tracker to distinguish between agent failures and human pivots.

### Step 6: Intervention Lineage Persistence

Create: **`.antigravity/interventions/`**

Every intervention is persisted as a JSON record:

```typescript
export interface InterventionRecord {
    interventionId: string;
    class: InterventionClass;
    timestamp: string;
    reason: string;
    targetSessionIds: string[];
    amendment?: string;
    newObjective?: string;
    /** Session IDs spawned as replacements (post-intervention) */
    replacementSessionIds: string[];
}
```

This enables forensic reconstruction: "Why was Session 42 killed? Because the operator fired an Architectural Spire at 2:17 AM and redesigned the entire ingress layer."

---

## Hard Constraints

1. **Freeze Mandate is active.** No new React webview panels. The quick-pick dialog and VS Code notifications are sufficient UI. The intervention command is registered through standard `package.json` contribution points.
2. **Never chat with the worker.** It is strictly forbidden to inject a human's correction as a chat message into an active agent session. The operator MUST halt, amend the Source of Truth, and restart.
3. **The Spire is the exception.** The Spire (Architectural Spire brainstorming session) is the ONLY context where open-ended human-agent conversation is permitted. This exception is explicitly scoped and isolated — it is not a loophole for general chatting with workers.
4. **Frozen sessions must not be auto-resumed.** Once `triggerIntervention()` is called, the session is permanently halted. Only `triggerWipeAndRestart()` or `resolveSession('superseded')` can move it to a terminal state. The `tick()` loop must never attempt to "un-halt" a session.
5. **File size limit: < 400 lines per file.**
6. **Strict TypeScript typing.** `InterventionClass` is a string literal union, not a free-form string.
7. **JSDoc on all exported functions and interfaces.**
8. **No empty catch blocks.** All errors logged with `[InterventionManager]` prefix.
9. **Do not modify `CDPHandler.ts`.**

---

## Verification Plan

1. **Compile clean:** `npm run compile` — zero errors.
2. **Unit test** (`src/test/InterventionManager.test.ts`):
   - `HALT_AND_AMEND`: Calling `initiateIntervention()` freezes the targeted session, does NOT inject a chat message, and triggers a Wipe-and-Restart with the amendment string.
   - `ARCHITECTURAL_SPIRE`: Calling `initiateIntervention()` freezes ALL active sessions, spawns a Scout contract with `targetHead: 'Antigravity UI'`, and the original sessions transition to `'superseded'` when the Spire completes.
   - Intervention records are persisted to `.antigravity/interventions/`.
3. **Command registration:** `antigravity.intervention` appears in the VS Code command palette and opens the quick-pick dialog.
4. **Integration:** Trigger a Halt and Amend during an active headless execution. Verify the agent restarts with the amendment injected as an Anti-Pattern and the old session is terminal.

---

## Success Criteria

When this phase is complete:

- The operator can **halt any active session** at any time without injecting a chat message.
- **Small corrections** (Halt and Amend) are applied by editing the Source of Truth, then the agent restarts cleanly on the corrected Hot Path.
- **Major scope expansions** (Architectural Spire) are isolated into a dedicated brainstorming session, preventing scope bleed onto the factory floor.
- **No mid-flight pivots.** The days of typing "actually, change everything" into an active agent chat are over. The operator manages state, not conversations.
- The entire intervention history is persisted as lineage records, enabling forensic reconstruction of every human-initiated scope change.
