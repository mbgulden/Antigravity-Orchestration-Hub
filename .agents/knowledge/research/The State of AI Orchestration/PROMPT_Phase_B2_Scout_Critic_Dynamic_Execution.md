# EXECUTION PROMPT: Phase B2 — The Scout-Critic Dynamic

> **Source Blueprint:** [13_Phase_B_Persona_Scouts_and_Strict_Scoping.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/13_Phase_B_Persona_Scouts_and_Strict_Scoping.md) — Section 2: "The Scout-Critic Dynamic"

---

## Objective

You are executing **Phase B2** of the Antigravity Architecture Freeze. The goal is to formalize the **Scout-Critic Dynamic** — a two-agent handshake protocol where Jules (cloud velocity) explores branching futures while Antigravity (local terminal authority) validates, refutes, and authorizes them before any code reaches `main`.

Currently, Jules and Antigravity both operate as generic task executors — they receive contracts and build. There is no formal mechanism for one to **explore** while the other **validates**. The Scout-Critic Dynamic introduces that asymmetry:

| Agent | Role | Persona | Superpower |
|---|---|---|---|
| **Jules** (Cloud) | **Scout** | `SCOUT-EXPLORER` | Velocity: can generate 10,000 lines/min across isolated branches |
| **Antigravity** (Local) | **Critic** | `CRITIC-VALIDATOR` | Authority: has native terminal access, CDP, and can test locally |

**Why this matters:** Without this dynamic, both agents commit directly to the same codebase, creating conflict storms. The Scout peeks into the future of an architectural decision on an isolated branch — then the Critic decides if that future is real. Only validated paths become implementation plans. This eliminates the most expensive failure mode: building an entire feature down a dead-end path.

---

## Architectural Context

### Current System State

The following execution domains already exist in [SwarmOrchestrator.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/SwarmOrchestrator.ts):

| Domain | Executor | Lines |
|---|---|---|
| `Headless API` | [HeadlessExecutor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/HeadlessExecutor.ts) | 256 |
| `Local AI` | [LocalExecutor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/LocalExecutor.ts) | — |
| `GitHub Jules` | [JulesExecutor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/JulesExecutor.ts) | 148 |
| `Antigravity UI` | [UiQueueProcessor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/UiQueueProcessor.ts) | — |

### The Problem

1. **`JulesExecutor.execute()` (line 54-146):** Jules receives a contract and immediately pushes to the **current branch** (`git push` on line 112). There is no branch isolation. Scout work should happen on ephemeral `scout/` branches — never on `main` or the user's working branch.

2. **No Scout→Critic handoff:** When Jules finishes, the contract is simply resolved (line 143-144). There is no mechanism to park the scout's results and present them to Antigravity for local validation. The scout's output just disappears into the dashboard log.

3. **No structured scout report format:** Jules currently returns raw `stdout` from the CLI (line 123-131). There is no schema for what a valid scout report looks like — just free-form text. The Critic has nothing structured to validate.

4. **No branch cleanup:** Scout branches are never pruned. Over time this creates branch pollution in the Git repo.

### Phase B1 Dependency

Phase B1 (Persona Registry) defines two personas that this phase operationalizes:
- **`SCOUT-EXPLORER`** — Persona #18: "Explores architectural possibilities... tests 2-3 viable paths"
- **`CRITIC-VALIDATOR`** — Persona #19: "Challenges Scout assumptions... ultimate filter before implementation"

This phase takes those persona definitions and builds the **execution machinery** that makes them work as a coordinated pair.

---

## What You Must Build

### Step 1: `ScoutReport.ts` — The Structured Report Schema (New File)

Create: **`src/engine/ScoutReport.ts`**

Define the schema for what a scout mission produces. This is the contract between Scout and Critic — a structured JSON payload, not free-form text.

```typescript
/**
 * ScoutReport.ts — Structured output schema for Scout exploration missions.
 *
 * When Jules operates as SCOUT-EXPLORER, the output is not raw code — it's
 * a structured report comparing 2-3 viable paths for an architectural
 * decision. The Critic (Antigravity) consumes this report to decide
 * which path (if any) becomes the implementation plan.
 */

/** A single explored path in the scout report */
export interface ScoutPath {
  /** Human-readable name for this path (e.g., "ZFS Native Encryption") */
  pathName: string;
  /** One-paragraph summary of this approach */
  summary: string;
  /** The scout's branch name where this was prototyped (e.g., "scout/zfs-encryption-1234") */
  branchName: string;
  /** Files created or modified during exploration */
  touchedFiles: string[];
  /** Estimated implementation effort in hours */
  estimatedEffort: number;
  /** Known risks and unknowns discovered during exploration */
  risks: string[];
  /** Concrete evidence that this path works (test results, benchmarks, etc.) */
  evidence: string[];
  /** Concrete evidence that this path fails or has blockers */
  blockers: string[];
}

/** The scout's overall recommendation */
export type ScoutVerdict = 'PATH_A_RECOMMENDED' | 'PATH_B_RECOMMENDED' | 'PATH_C_RECOMMENDED' | 'NO_CLEAR_WINNER' | 'ALL_PATHS_BLOCKED';

/** The critic's validation outcome */
export type CriticVerdict = 'VALIDATED' | 'REJECTED' | 'NEEDS_MORE_DATA' | 'PARTIAL_VALIDATION';

/** The full structured scout report */
export interface ScoutReport {
  /** Unique ID tying this report to its originating contract */
  contractThreadId: string;
  /** The original decision/question the scout was sent to explore */
  explorationObjective: string;
  /** ISO timestamp when the scout completed exploration */
  completedAt: string;
  /** The 2-3 explored paths */
  paths: ScoutPath[];
  /** The scout's recommended path with justification */
  verdict: ScoutVerdict;
  /** Free-form reasoning explaining the verdict */
  verdictReasoning: string;
  /** The branch (if any) that the scout considers the Hot Path */
  recommendedBranch: string | null;
}

/** The critic's structured response to a scout report */
export interface CriticReview {
  /** The scout report being reviewed */
  scoutReportId: string;
  /** The critic's decision */
  verdict: CriticVerdict;
  /** Path-by-path validation results */
  pathValidations: {
    pathName: string;
    validated: boolean;
    localTestResults: string;
    objections: string[];
  }[];
  /** The path authorized for implementation (null if rejected) */
  authorizedPath: string | null;
  /** Implementation constraints the critic is imposing */
  constraints: string[];
  /** ISO timestamp of the review */
  reviewedAt: string;
}
```

### Step 2: `ScoutCriticOrchestrator.ts` — The Coordination Engine (New File)

Create: **`src/engine/ScoutCriticOrchestrator.ts`**

This is the orchestration layer that manages the Scout→Critic lifecycle. It does NOT replace `SwarmOrchestrator` — it is called by `SwarmOrchestrator` when a contract uses the `SCOUT-EXPLORER` persona.

**Responsibilities:**

1. **`dispatchScoutMission(contract: AgentContract): Promise<void>`**
   - Validate that the contract's persona is `SCOUT-EXPLORER`.
   - Create an ephemeral Git branch: `scout/${contract.threadId}` from the current HEAD.
   - Modify the Jules invocation to target this scout branch (NOT push to current branch).
   - Inject the Scout persona's system prompt + the structured `ScoutReport` JSON schema into the Jules task description, instructing Jules to leave its findings as a `scout_report.json` file in `.antigravity/scout-reports/`.
   - Fire the `JulesExecutor` with the modified contract.
   - Register a scout report watcher (filesystem or polling) that triggers when the report file appears.

2. **`processScoutReport(reportPath: string): Promise<void>`**
   - Parse the `scout_report.json` from disk.
   - Validate it against the `ScoutReport` interface (runtime type check — the report comes from LLM output so it MUST be validated).
   - Persist the validated report to `.antigravity/scout-reports/${contractThreadId}.json`.
   - Create a new `AgentContract` with persona `CRITIC-VALIDATOR` and targetHead `Antigravity UI`.
   - Inject the full scout report into the Critic contract's task description as structured data.
   - Dispatch the Critic contract to `UiQueueProcessor` (Antigravity local).

3. **`processCriticReview(review: CriticReview): Promise<void>`**
   - If `verdict === 'VALIDATED'`:
     - Fast-forward merge the scout's `authorizedPath` branch into a new `feature/` branch.
     - Create a new `AgentContract` for the actual implementation using the appropriate domain persona.
     - Log the scout→critic→implementation lineage to the SessionTracker.
   - If `verdict === 'REJECTED'`:
     - Delete the scout branches.
     - Log the rejection reason.
     - Notify the user via VS Code notification.
   - If `verdict === 'NEEDS_MORE_DATA'`:
     - Create a narrower follow-up scout contract.
     - Inject the critic's specific questions into the new scout mission.
   - If `verdict === 'PARTIAL_VALIDATION'`:
     - Merge only the validated portions.
     - Create targeted follow-up scout contracts for the unvalidated parts.

4. **`cleanupScoutBranches(olderThanHours: number): Promise<void>`**
   - List all `scout/*` branches.
   - Delete any with commits older than `olderThanHours` (default: 72).
   - This prevents branch pollution over time.

### Step 3: Refactor `JulesExecutor.ts` — Branch Isolation

In [JulesExecutor.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/JulesExecutor.ts):

**Current problem (lines 105-112):** Jules does `git add .`, `git commit`, and `git push` directly on the user's current branch. This is catastrophic for scout missions — it bleeds uncommitted scout explorations into the user's working branch.

**Modification:**

Add a `scoutBranch?: string` field to the execution context. When present, Jules must:

```typescript
// Before the commit/push block:
if (scoutBranch) {
    // Create and switch to the scout branch
    await this._executeShellCommand(cwd, `git checkout -b ${scoutBranch}`);
}

// ... existing git add / commit logic ...

// Replace the unconditional push:
if (scoutBranch) {
    await this._executeShellCommand(cwd, `git push origin ${scoutBranch}`);
    // Return to the original branch after push
    await this._executeShellCommand(cwd, `git checkout -`);
} else {
    await this._executeShellCommand(cwd, 'git push');
}
```

**Extend the `execute()` signature** to accept an options bag:
```typescript
export interface JulesExecutionOptions {
    /** If set, Jules operates on this branch instead of the current one */
    scoutBranch?: string;
    /** If true, Jules must produce a ScoutReport JSON instead of direct implementations */
    isScoutMission?: boolean;
}

public async execute(contract: AgentContract, options?: JulesExecutionOptions): Promise<void>
```

### Step 4: Refactor `SwarmOrchestrator.ts` — Route Scout Contracts

In [SwarmOrchestrator.ts](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/src/engine/SwarmOrchestrator.ts):

**Modify `spawnDelegatesFromContracts()` (line 89-160):**

Add a new routing condition BEFORE the existing `targetHead` segregation. When a contract's persona is `SCOUT-EXPLORER`, route it through the `ScoutCriticOrchestrator` instead of directly to `JulesExecutor`:

```typescript
import { ScoutCriticOrchestrator } from './ScoutCriticOrchestrator';
import { isValidPersonaId } from './PersonaRegistry';

// In the constructor, add:
private _scoutCriticOrchestrator: ScoutCriticOrchestrator;

// In spawnDelegatesFromContracts():
// BEFORE routing by targetHead, intercept scout missions:
const scoutContracts = contracts.filter(c => c.personaId === 'SCOUT-EXPLORER');
const regularContracts = contracts.filter(c => c.personaId !== 'SCOUT-EXPLORER');

// Route scouts through the Scout-Critic pipeline
for (const scoutContract of scoutContracts) {
    this._budgetManager.initializeThread(/* ... */);
    this._contractManager.createContract(scoutContract);
    this._sessionTracker.createSession(scoutContract.threadId, scoutContract.role);
    
    this._scoutCriticOrchestrator.dispatchScoutMission(scoutContract).catch((e: unknown) => {
        console.error(`[ScoutCritic] Scout mission failed for ${scoutContract.threadId}:`, e);
        this._resolveSessionAsFailed(scoutContract.threadId);
    });
}

// Then process regularContracts through existing routing...
```

### Step 5: Wire Critic Contracts into the UI Queue

When `ScoutCriticOrchestrator.processScoutReport()` creates a `CRITIC-VALIDATOR` contract, it must be routed through the existing `UiQueueProcessor` so that Antigravity (the local agent with terminal access) receives it in the sidebar.

The Critic contract's task description must include:

```typescript
const criticTaskDescription = `
[SCOUT-CRITIC HANDSHAKE — CRITIC PHASE]

You are the CRITIC-VALIDATOR. A Scout agent (Jules) has explored the following architectural decision and returned a structured report. Your job is to CHALLENGE the scout's assumptions, TEST pieces locally, and produce a CriticReview verdict.

## Scout Report
${JSON.stringify(scoutReport, null, 2)}

## Your Mandate
1. Read each explored path carefully.
2. For paths with strong evidence, attempt to reproduce key claims locally (e.g., run the benchmark, check the dependency, verify the API exists).
3. For paths with blockers, verify the blocker is real — not a scout hallucination.
4. Produce your verdict as a structured JSON saved to:
   .antigravity/critic-reviews/${scoutReport.contractThreadId}.json

## Verdict Options
- VALIDATED: The recommended path is confirmed. Authorize for implementation.
- REJECTED: All paths are flawed. Do not proceed. Explain why.
- NEEDS_MORE_DATA: The scout's exploration was insufficient. List specific follow-up questions.
- PARTIAL_VALIDATION: Some paths work, others don't. Cherry-pick the valid portions.

When finished, output exactly [CRITIC_REVIEW_COMPLETE].
`;
```

### Step 6: Filesystem Persistence & Monitoring

Create the following directory structure in the workspace `.antigravity/` folder:

```
.antigravity/
├── scout-reports/         # Scout JSON reports land here
│   ├── {threadId}.json    # One report per scout mission
├── critic-reviews/        # Critic JSON reviews land here
│   ├── {threadId}.json    # One review per critic session
├── scout-lineage/         # Links scout → critic → implementation
│   ├── {threadId}.json    # Lineage record per decision chain
```

The Supervisor Daemon at `http://127.0.0.1:5001` should be notified of new scout reports and critic reviews via a POST to `/api/scout-event`:

```typescript
interface ScoutEvent {
    type: 'SCOUT_REPORT_FILED' | 'CRITIC_REVIEW_FILED' | 'PATH_AUTHORIZED' | 'PATH_REJECTED' | 'SCOUT_BRANCHES_CLEANED';
    contractThreadId: string;
    timestamp: string;
    payload: ScoutReport | CriticReview | { branchesDeleted: string[] };
}
```

---

## Hard Constraints

1. **Freeze Mandate is active.** No new UI tabs or React components. The Scout-Critic Dynamic is engine-internal orchestration.
2. **Branch isolation is non-negotiable.** Scout branches MUST be prefixed `scout/` and MUST NOT touch `main` or the user's working branch. `git push origin scout/{threadId}` — never `git push`.
3. **Never auto-merge to main.** Even validated scout paths go to `feature/` branches — never directly to `main`. The human decides when to merge to `main`.
4. **ScoutReport and CriticReview MUST be validated at parse time.** The data comes from LLM output. Every field must be runtime-checked with type guards before being trusted.
5. **File size limit: < 400 lines per file.** `ScoutCriticOrchestrator.ts` must stay lean — extract the Git operations into a helper if needed.
6. **Strict TypeScript typing.** No `any` types on scout/critic interfaces.
7. **JSDoc on all exported functions and interfaces.** Explain the WHY of the Scout-Critic handshake.
8. **No empty catch blocks.** All errors logged with `[ScoutCritic]` prefix.
9. **BudgetManager must be respected.** Scout missions and critic reviews both consume budget tokens — track them.
10. **Do not modify `CDPHandler.ts`.**
11. **SessionTracker integration.** Both scout and critic sessions MUST be tracked via `SessionTracker.createSession()` so the OrchestratorAgent's tick loop can detect stalls.

---

## Scout-Critic State Machine

The lifecycle of a single Scout-Critic cycle follows this deterministic state machine:

```
SCOUT_DISPATCHED → [Jules explores on scout/ branch]
       ↓
SCOUT_REPORT_FILED → [ScoutReport.json appears on disk]
       ↓
CRITIC_DISPATCHED → [Antigravity receives report in UI queue]
       ↓
CRITIC_REVIEW_FILED → [CriticReview.json appears on disk]
       ↓
   ┌────────────────────────────┐
   │ VALIDATED → MERGE_TO_FEATURE → IMPLEMENTATION_PLANNED
   │ REJECTED → BRANCHES_CLEANED → [END]
   │ NEEDS_MORE_DATA → SCOUT_DISPATCHED (narrower scope)
   │ PARTIAL_VALIDATION → CHERRY_PICK → SCOUT_DISPATCHED (remaining)
   └────────────────────────────┘
```

Each state transition is persisted to the scout-lineage folder, enabling the Supervisor Daemon to reconstruct the full decision chain for any architectural choice.

---

## Verification Plan

1. **Compile clean:** `npm run compile` — zero errors.
2. **Package:** `npx @vscode/vsce package --no-dependencies --skip-license` — valid `.vsix`.
3. **Unit test** (`src/test/ScoutCriticOrchestrator.test.ts`):
   - `dispatchScoutMission()` creates a `scout/` branch and does NOT push to the current branch.
   - `processScoutReport()` validates the JSON schema and rejects malformed reports.
   - `processCriticReview()` correctly routes VALIDATED/REJECTED/NEEDS_MORE_DATA verdicts.
   - `cleanupScoutBranches()` deletes branches older than the threshold.
   - A full scout→critic→implementation cycle produces a valid lineage record.
4. **Unit test** (`src/test/ScoutReport.test.ts`):
   - `ScoutReport` type guards correctly validate valid and invalid payloads.
   - `CriticReview` type guards correctly validate valid and invalid payloads.
5. **Integration:** Trigger a scout mission via the Dashboard and confirm:
   - Jules creates a `scout/` prefixed branch.
   - A `ScoutReport.json` appears in `.antigravity/scout-reports/`.
   - Antigravity receives the critic contract in the UI sidebar.
   - The critic's verdict triggers the correct downstream action.

---

## Success Criteria

When this prompt is fully executed:

- **Jules operates as a Scout** when assigned the `SCOUT-EXPLORER` persona — exploring 2-3 viable paths on isolated branches, producing structured `ScoutReport` JSON.
- **Antigravity operates as a Critic** when assigned the `CRITIC-VALIDATOR` persona — receiving scout reports, testing claims locally, and producing structured `CriticReview` JSON.
- **The handshake is deterministic:** SCOUT_DISPATCHED → SCOUT_REPORT → CRITIC_DISPATCHED → CRITIC_REVIEW → (VALIDATED | REJECTED | NEEDS_MORE_DATA).
- **Branch isolation is enforced.** Scout experiments never bleed into `main` or the user's working branch.
- **The entire decision chain is persisted** as lineage records, enabling forensic reconstruction of why any architectural path was chosen.
- **Zero commit chaos.** The days of two agents pushing conflicting commits to the same branch are over.
