# EXECUTION PROMPT: Phase B3 — Strict Scoping for Jules

> **Source Blueprint:** [13_Phase_B_Persona_Scouts_and_Strict_Scoping.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/13_Phase_B_Persona_Scouts_and_Strict_Scoping.md) — Section 3: "Strict Scoping for Jules"

---

## Objective

You are executing **Phase B3** of the Antigravity Architecture Freeze. The goal is to implement **Strict Scoping for Jules**, preventing runaway generations and "Feature Spiderwebs" (where an agent tasked with modifying `SyncEngine.ts` ends up unnecessarily refactoring `App.tsx` and breaking the build).

Because Jules operates at extreme velocity (generating up to 10,000 lines a minute), drifting out of scope is a catastrophic failure mode. To prevent this, the prompt payload sent to Jules must be prepended with a rigid, JSON-formatted **Scope Box**. 

If Jules attempts to operate outside these boundaries, the Orchestrator must slice the output, emit a hard 403-style boundary error, and trigger a contextual rewind to force Jules to reconsider its approach without falling out of scope.

---

## Architectural Context

### The Anatomy of a Scope Box

The mechanism of restriction relies on prepending a strict JSON object to the natural language prompt. This defines the absolute boundaries for the AI's sandbox.

Example layout required in the payload:
```json
{
  "allowed_files": ["src/SyncEngine.ts"],
  "forbidden_directories": ["src/ui/", "src/components/"],
  "max_actions": 5,
  "objective_exit_criteria": "The SyncEngine tests pass without type errors."
}
```

### Current Vulnerability

Currently, `AgentContract` has basic `allowedDirectories` and `readOnlyDirectories`, but:
1. They are not structured as machine-readable JSON at the top of the payload.
2. There are no definitive file-level restrictions (`allowed_files`).
3. There is no `forbidden_directories` array to establish hard out-of-bounds metrics.
4. There is no `max_actions` limiter.
5. In `JulesExecutor.ts`, Jules is launched via `jules remote new --session "${safePrompt}"`, which currently receives only a basic string description without a structured 403-enforcement container.

---

## What You Must Build

### Step 1: Define `ScopeBox` Schema

Create or augment the types in **`src/engine/ContractManager.ts`** (or standalone `ScopeBox.ts`):

```typescript
/**
 * The restrictive boundaries in which a Swarm Worker is allowed to operate.
 */
export interface ScopeBox {
    allowed_files: string[];
    forbidden_directories: string[];
    max_actions: number;
    objective_exit_criteria: string;
}
```

Update `AgentContract` to inherently include a `scopeBox: ScopeBox` object.

### Step 2: Inject Scope Box into `JulesExecutor.ts`

In [JulesExecutor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/JulesExecutor.ts), modify the constructed payload before invoking `jules remote new`.

1. Deeply stringify the `ScopeBox` object.
2. Prepend it to the top of the Jules session instruction explicitly labeled as the strict execution boundary.

```typescript
const scopeBoxJson = JSON.stringify(contract.scopeBox, null, 2);
const augmentedPrompt = `[STRICT SCOPE BOX ENFORCEMENT]
You are bound absolutely by the following JSON boundary configuration. You must NOT read or modify files outside \`allowed_files\`. You must NOT enter \`forbidden_directories\`.

${scopeBoxJson}

[TASK DESCRIPTION]
${contract.taskDescription}
`;
```

### Step 3: Implement 403-Boundary Interception

Since Jules is a cloud process, to emulate the 403 interception natively, you must inject explicit "Self-Correction/Orchestrator Simulation" instructions into the Jules payload or configure the Local executors (`HeadlessExecutor.ts` and `LocalExecutor.ts`) to wrap tools with interception middleware.

For the Jules Payload, append the following explicit rule set to ensure Jules self-terminates or forces a rewind:

> **Jules' Implementation Rule:** If you attempt to use any tool to read or modify a file outside the `allowed_files` array, the Orchestrator will instantly reject the tool call with a hard 403-style boundary error. When you hit a 403, you MUST trigger a contextual rewind, pause, and formulate a new approach using only allowed files.

### Step 4: Refactor `SwarmPlanner.ts`

In `SwarmPlanner.ts` (`_decomposePrompt`), update the LLM prompt that writes the decomposed contracts. The LLM must now explicitly generate the `ScopeBox` JSON parameters for every sub-agent it spawns.

- The Planner must ensure that sub-agents are given highly targeted `allowed_files` (1-3 files max).
- The Planner must fill out `objective_exit_criteria` so the child agent knows exactly when to stop.

---

## Hard Constraints

1. **Freeze Mandate is active.** This is a restriction tuning phase. Do not add React components or new UI tabs.
2. **JSON Header is mandatory.** The Scope Box must be valid JSON injected at the very start of the prompt payload.
3. **`max_actions` must be enforced.** Budgeting constraints inside the Scope Box ensure no runaway loops.
4. **Strict TypeScript typing.** Update interfaces and ensure properties are runtime-safe.
5. **JSDoc on all exported functions.** Explain why the scope box exists.
6. **No empty catch blocks.** Log all errors properly labeled `[ScopeBoxEnforcer]`.

---

## Verification Plan

1. **Compile clean:** `npm run compile` — zero errors.
2. **Unit test** (`src/test/ScopeBox.test.ts`):
   - `SwarmPlanner` decomposition successfully outputs the new `scopeBox` JSON fields.
   - `AgentContract` initialization respects the `ScopeBox` assignments.
3. **Integration:** 
   - Construct a megaprompt: "Refactor the SyncEngine.ts logic".
   - Verify that the resulting contract explicitly sets `forbidden_directories: ["src/ui/", "src/components/"]`.
   - Check the console logs prior to `jules remote new` to ensure the JSON block is cleanly prepended to the task prompt.
4. **Execution:** 
   - The executed prompt instructs Jules to abort or rewind when encountering out-of-scope files.

---

## Success Criteria

- The Swarm Planner successfully limits agent scope proactively using `allowed_files` instead of generic directory access.
- Jules' invocation string explicitly carries the strict JSON Scope Box at the top of the string.
- Jules handles 403 simulation directives natively, rewinding its methodology rather than brute-forcing into bounded directories.
- The system achieves determinism by preventing 10,000-line "Feature Spiderweb" cascades.
