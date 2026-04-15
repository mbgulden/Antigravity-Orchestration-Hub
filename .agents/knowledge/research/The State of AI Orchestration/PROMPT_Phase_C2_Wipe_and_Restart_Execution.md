# EXECUTION PROMPT: Phase C2 — The Wipe-and-Restart Protocol

> **Source Blueprint:** [14_Phase_C_Context_Culling_and_Memory_Wipes.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/14_Phase_C_Context_Culling_and_Memory_Wipes.md) — Section 2: "The Wipe-and-Restart Protocol"

---

## Objective

You are executing **Phase C2** of the Antigravity Architecture Freeze. The goal is to completely eliminate conversational error-correction and implement a deterministic **Wipe-and-Restart Protocol** to handle AI failure states and loops.

The most profound architectural shift in context management is how we handle failure. 
*We do not gamble. We do not hope the LLM figures it out.* 

If an agent enters a failure loop (e.g., repeatedly trying to run a broken command, or getting stuck in a logic trap), yelling at the agent by injecting a conversational nudge ("You are looping, please stop!") actively harms the session. The model's attention mechanism locks onto the failure, bloats the context window, and usually doubles down on the mistake. 

The Orchestrator must detect the stall, pause the agent, securely extract what was learned, permanently wipe the polluted memory, and restart a fresh, perfectly pruned session that explicitly forbids the failure path.

---

## Architectural Context

### Jules' Warning: The Danger of "Blind" Restarts

Anthropic's research proves that while wiping corrupted memory is essential, restarting an LLM on the exact same prompt with zero context of the failure guarantees it will make the exact same mistake. 

The "extracted learning" injected into the fresh session MUST take the form of an explicit Anti-Pattern rule. 

**Example Warning Injection:**
```
[ANTI-PATTERN DISCOVERED in previous failed attempt] 
Do NOT attempt to use fs.readFileSync on the SQLite database; the file is locked by the Daemon. 
You MUST use the /api/v1/state HTTP endpoint instead.
```
This gives the fresh, un-polluted agent a deterministic guardrail. It starts exactly on the "Hot Path" knowing precisely what dead ends to avoid.

### The Execution Loop

1. **Stall Detection:** The orchestrator detects a loop (e.g., executing the exact same terminal command 3 times within 10 turns, or encountering the same TypeScript error repeatedly).
2. **Halt:** The session is immediately paused. No "conversational nudges" are permitted. The agent is suspended.
3. **Extraction:** The orchestrator queries a high-tier reasoning model (or the specialized `CORE-LOGIC-PLANNER`) with exactly the last ~10 turns of the stalled context. It asks: *What did the agent learn? What files were used? What is the strict scope? What failed?*
4. **The Wipe:** The old conversation is permanently discarded from the active execution state.
5. **Restart on the Hot Path:** A fresh, completely empty session is initialized. The system prompt is rebuilt incorporating the extracted learnings as a strict Anti-Pattern. The agent is released, fully refreshed.

---

## What You Must Build

### Step 1: `StallDetector.ts` (New Core Engine Tool)

Create: **`src/engine/StallDetector.ts`**

This class evaluates the `SessionState` trajectory. It must contain heuristics for identifying a logic failure.
- Rule 1: Similar Command Loop (Agent tries to run variations of an invalid bash command > 3 times).
- Rule 2: Output Stagnation (Agent's explanations or logic outputs match > 90% across 3 turns).
- Rule 3: Error Persistence (The exact same compiler or test error is returned across multiple execution attempts).

```typescript
export interface StallDetectionResult {
    isStalled: boolean;
    reason: string | null;
    stalledTurns: any[]; // The problematic tail of the conversation
}
```

### Step 2: `ContextExtractor.ts` (LLM-Powered Autopsy)

Create: **`src/engine/ContextExtractor.ts`**

When a stall is detected, this class packages the failed state and asks an intelligent model to perform an autopsy.

```typescript
export interface ExtractionResult {
    whatWasLearned: string[];
    filesModified: string[];
    antiPatternRule: string; // "Do NOT attempt X because Y"
    nextStepRecommendation: string;
}
```

### Step 3: Refactor Orchestrator `tick()` Loop

In **`OrchestratorAgent.ts`** or **`SessionTracker.ts`**, intercept the normal execution validation logic.
1. Check `StallDetector.evaluate(sessionState)`.
2. If `isStalled === true`, immediately set the session status to `halted`.
3. Do NOT inject a message back to the agent.
4. Execute `ContextExtractor.performAutopsy()`.
5. Call the `Wipe` function.

### Step 4: The Restart Integration

Enhance `AgentContract` and `HandoffProtocol` (or whoever spawns worker shells) to accept an `antiPatternRule` parameter.

When the session restarts:
- The context window is completely empty of prior messages.
- The System Prompt receives a highly visible block:

```text
[CRITICAL SYSTEM RESTART MEMORY]
You are picking up an in-progress task. A previous worker encountered a critical failure. 
You must read the following Anti-Pattern and NEVER repeat it:
>>> {antiPatternRule} <<<

Resume execution at: {nextStepRecommendation}
```

---

## Hard Constraints

1. **Freeze Mandate is active.** This is entirely invisible, backend orchestration work. No GUI modifications.
2. **Never nudge.** It is strictly forbidden to `POST` a message to a looping agent saying "You are failing." You must halt and wipe.
3. **Structured Autopsy.** The `ContextExtractor` must return a strictly typed JSON object so the orchestrator can inject the exact parameters. Do not rely on free-form LLM autopsy text.
4. **Strict TypeScript typing.** 
5. **No empty catch blocks.** All extraction failures must default to a hard crash of the contract to prevent infinite recursive autopsies.

---

## Verification Plan

1. **Compile clean:** `npm run compile` — zero errors.
2. **Unit test** (`src/test/StallDetector.test.ts`):
   - Mocks a session history array with 4 identical `bash` commands. Detector must return `isStalled = true`.
   - Mocks 4 distinct bash commands that represent progress. Detector must return `isStalled = false`.
3. **Integration Test:**
   - Inject a simulated loop into an active session.
   - Verify the Orchestrator halts the thread automatically.
   - Verify the `ContextExtractor` yields a valid `antiPatternRule`.
   - Verify a new session thread is spawned with zero chat history but containing the explicit Anti-Pattern in the system prompt.

---

## Success Criteria

- "Conversational nudging" is entirely removed from the Antigravity Orchestration Hub. 
- Looping LLMs are caught deterministically, autopsied securely, and restarted cleanly.
- The system achieves high resilience by preventing context pollution while retaining hard-won programmatic learnings across restarts.
