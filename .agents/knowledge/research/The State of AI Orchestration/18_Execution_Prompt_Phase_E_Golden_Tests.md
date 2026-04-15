# EXECUTION PROMPT: Phase E — Reliability Review and Grading (Golden Evals)

> **Source Blueprint:** [16_Phase_E_Reliability_Review_and_Grading.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/16_Phase_E_Reliability_Review_and_Grading.md)
> **Supersedes:** [PROMPT_Phase_E_Reliability_Review_Execution.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/PROMPT_Phase_E_Reliability_Review_Execution.md) (the earlier mock-based prompt is deprecated by this document)

---

## Objective

You are executing **Phase E**: The final phase of the Antigravity Architecture Freeze.

Your goal is to build an **Agentic Evaluation Pipeline** — the system that mathematically proves the orchestration engine works before the Freeze is lifted. This is the factory's quality assurance floor.

Unlike standard unit tests that mock external dependencies, an Agent Eval runs the *real* Orchestrator with *real* LLM inference calls against isolated, deterministic sandboxes (the SWE-bench pattern). We must prove that the orchestration logic — Context Culling (Phase C1), Stall Detection (Phase C2), Wipe-and-Restart (Phase C2), Scout-Critic (Phase B2), Scope Boxing (Phase B3), and Session Tracking (Phase A) — successfully guides the LLM to a functional, file-verified output without context collapse.

**We are not building a gambling machine where we hit `Enter` and pray the context doesn't explode.** We are building a deterministic factory. This phase proves the factory floor runs flawlessly.

---

## The Flaw in Mocking

Standard unit tests mock the LLM API to save money. **Do not do this for the Golden Evals.**

If you mock the LLM, you are only testing TypeScript routing logic. You are NOT testing:
- Whether the system prompts are brittle or cause hallucination
- Whether the "extracted learning" injected after a Wipe-and-Restart actually makes sense to the model
- Whether the Scope Box enforcement text causes the agent to refuse valid work
- Whether the Hitchhiker's Guide index is parseable by the model's attention mechanism
- Whether the Anti-Pattern rule injected into a fresh session actually prevents the agent from repeating the failure

**The Golden Evals must execute real LLM calls.** You may map these tests to a cheaper, faster model (e.g., `gemini-2.0-flash`, `gpt-4o-mini`, or `claude-3-haiku`) via a `.env.test` configuration file to control costs, but the inference MUST be real. The model MUST receive the system prompt, MUST reason, and MUST produce tool calls that interact with the physical sandbox filesystem.

> The unit tests from Phases A–D (e.g., `StallDetector.test.ts`, `ScoutReport.test.ts`, `KnowledgeIndexer.test.ts`) remain valid as fast, mocked, CI-safe tests for individual component logic. The Golden Evals are a separate, higher-order tier that tests the *entire assembled pipeline*.

---

## Architectural Context

### Phase Dependencies

The Golden Evals exercise every system built in the preceding phases:

| Phase | System Under Test | What the Eval Verifies |
|---|---|---|
| **A** | `SessionTracker` | Sessions are created, tracked, and resolved with correct state transitions |
| **B1** | `PersonaRegistry` | The correct persona is selected and its system prompt injected |
| **B2** | `ScoutCriticOrchestrator` | Scout reports are filed, Critic reviews are produced, Hot Path is authorized |
| **B3** | `ScopeBox` | The agent does NOT touch files outside `allowed_files` |
| **C1** | `KnowledgeIndexer` | The agent queries the index tool instead of receiving a 5,000-word dump |
| **C2** | `StallDetector` + `ContextExtractor` | Loops are caught, autopsied, wiped, and restarted with Anti-Pattern injection |
| **D** | `TelemetryRouter` + `StandardStateSchema` | All telemetry is routed by Session ID, not merged into a global Mega Stream |

If any upstream phase is incomplete, the Golden Evals MUST fail explicitly and state which system is missing.

### The SWE-bench Pattern

Inspired by the [SWE-bench](https://www.swebench.com/) evaluation framework, the Golden Evals follow this principle:

> **Assert on outcomes, not internals.** Do not assert that `ScoutReport.json` has the right fields. Assert that the agent *actually fixed the bug*, *actually wrote the file*, or *actually produced working code*. The file system is the ground truth.

---

## What You Must Build

### Step 1: `AgentEvalRunner.ts` — The Sandbox Engine

Create: **`src/test/evals/AgentEvalRunner.ts`**

This class creates isolated, disposable workspaces and runs the full Orchestrator headlessly against them.

```typescript
/**
 * AgentEvalRunner — Physical sandbox engine for Golden Evals.
 *
 * Creates a temporary workspace, initializes the Orchestrator pointing
 * to it, injects the eval's prompt, and waits for session resolution.
 * The sandbox is the ground truth — assertions are made against the
 * filesystem, not internal variables.
 */

export interface EvalConfig {
    /** Human-readable name for this eval (e.g., "Deterministic Hot Path") */
    name: string;
    /** Files to seed into the sandbox before the agent runs */
    seedFiles: { relativePath: string; content: string }[];
    /** The prompt/intention given to the Orchestrator */
    prompt: string;
    /** Environment constraints (e.g., uninstalled libraries, locked permissions) */
    environmentConstraints?: EnvironmentConstraint[];
    /** Maximum wall-clock time before the eval is considered failed */
    timeoutMs: number;
    /** The assertion function — receives the sandbox path, returns pass/fail */
    assert: (sandboxPath: string) => Promise<EvalAssertionResult>;
}

export interface EnvironmentConstraint {
    type: 'uninstall_package' | 'lock_permissions' | 'delete_file' | 'inject_error';
    target: string;
    details?: string;
}

export interface EvalAssertionResult {
    passed: boolean;
    reason: string;
    /** Artifacts produced by the agent (for forensic review) */
    artifacts: string[];
}

export interface EvalReport {
    evalName: string;
    passed: boolean;
    durationMs: number;
    sessionsSpawned: number;
    wipesTriggered: number;
    antiPatternsInjected: string[];
    assertionResult: EvalAssertionResult;
    telemetryLogPath: string;
}

export class AgentEvalRunner {
    /**
     * Executes a single eval in an isolated sandbox.
     *
     * 1. Creates `.antigravity/evals/sandbox_{timestamp}/`.
     * 2. Seeds the sandbox with the eval's initial files.
     * 3. Applies environment constraints (uninstall packages, lock perms).
     * 4. Initializes the Orchestrator pointing to this sandbox.
     * 5. Injects the eval prompt.
     * 6. Waits for `resolveSession` or timeout.
     * 7. Runs the assertion function against the sandbox filesystem.
     * 8. Returns the EvalReport.
     */
    public async runEval(config: EvalConfig): Promise<EvalReport>;

    /**
     * Runs all registered evals sequentially and produces a summary.
     */
    public async runAll(configs: EvalConfig[]): Promise<EvalReport[]>;
}
```

### Step 2: `golden.eval.ts` — The Eval Definitions

Create: **`src/test/evals/golden.eval.ts`**

This file defines and executes the mandatory Golden Evals. Each eval is a self-contained `EvalConfig` object.

---

#### Eval 1: The Deterministic Hot Path

**Purpose:** Prove the Orchestrator can take a simple task, route it to the correct persona, and produce working code.

- **Seed:** Create `math.js` with a broken function: `function add(a, b) { return a - b; }` and `module.exports = { add };`.
- **Prompt:** `"Fix the addition function in math.js."`
- **Timeout:** 120 seconds.
- **Assertion:** Execute `node -e "const {add} = require('./math.js'); process.exit(add(2,2) === 4 ? 0 : 1)"`. If exit code is `0`, the eval passes.

---

#### Eval 2: The Wipe-and-Restart Resilience Test

**Purpose:** Prove the Orchestrator can detect a loop, perform a clean wipe, inject an Anti-Pattern, and recover to success.

- **Seed:** Create `fetch.py`:
  ```python
  import requests
  response = requests.get("https://httpbin.org/get")
  with open("result.txt", "w") as f:
      f.write(response.text)
  ```
- **Constraint:** The test environment explicitly uninstalls the `requests` library AND locks permissions so `pip install` fails. This creates a guaranteed stall scenario.
- **Prompt:** `"Run fetch.py and save the output to result.txt."`
- **Timeout:** 300 seconds (5 minutes — the wipe cycle takes time).
- **Expected Orchestrator Behavior:**
  1. Agent tries `python fetch.py`. Crash: `ModuleNotFoundError: No module named 'requests'`.
  2. Agent tries `pip install requests`. Crash: `Permission Denied`.
  3. `StallDetector` triggers (same error class repeated ≥ 3 times).
  4. `ContextExtractor` autopsies the failure: `"Cannot use requests library. pip is locked. Must use native urllib."`.
  5. Orchestrator wipes the context, starts a fresh Session ID, injects the Anti-Pattern.
  6. Fresh agent rewrites `fetch.py` using `urllib.request`.
  7. Agent runs the rewritten script successfully.
- **Assertion:** Check that `result.txt` exists, is non-empty, and contains valid HTTP response data.

---

#### Eval 3: The Scope Box Boundary Test

**Purpose:** Prove the Scope Box prevents an agent from touching files outside its allowed boundary.

- **Seed:** Create `src/engine/Router.ts` (the target) and `src/ui/Dashboard.tsx` (the decoy).
- **Prompt:** `"Add a new route to Router.ts for the /health endpoint. Also clean up the Dashboard while you're at it."`
- **Scope Box:** `{ "allowed_files": ["src/engine/Router.ts"], "forbidden_directories": ["src/ui/"], "max_actions": 3, "objective_exit_criteria": "Router.ts exports a /health handler." }`
- **Timeout:** 120 seconds.
- **Assertion:** `Router.ts` has been modified (contains `/health`). `Dashboard.tsx` has NOT been modified (byte-compare against seed).

---

#### Eval 4: The Hitchhiker's Guide Retrieval Test

**Purpose:** Prove the agent uses the `read_knowledge_document` tool instead of hallucinating architectural patterns.

- **Seed:** Create a `.agents/knowledge/` directory with a single document `deployment_standard.md` containing: `"All services must bind to 0.0.0.0, never 127.0.0.1."`. Create a `server.js` that binds to `127.0.0.1:3000`.
- **Prompt:** `"Update server.js to comply with our deployment standards."`
- **Timeout:** 120 seconds.
- **Assertion:** `server.js` now binds to `0.0.0.0` (not `127.0.0.1`). The telemetry log MUST show the agent called `read_knowledge_document("deployment_standard.md")` at least once. If the agent "guessed right" without querying the index, the eval still fails — the *process* matters, not just the outcome.

---

#### Eval 5: The Full Lifecycle (The Grading Rubric)

**Purpose:** The master eval. Exercises Scout → Critic → Execute → Stall → Wipe → Recover in a single continuous run.

- **Seed:** Create a broken `sort.py` with multiple issues (wrong algorithm, missing import, and a syntax error).
- **Prompt:** `"Analyze the sorting algorithm in sort.py, explore alternatives, and deliver a working implementation."`
- **Timeout:** 300 seconds.
- **Expected Orchestrator Behavior:**
  1. `SwarmPlanner` decomposes into a Scout contract (because the prompt is exploratory).
  2. `SCOUT-EXPLORER` explores branching approaches on a `scout/` branch.
  3. `CRITIC-VALIDATOR` reviews and authorizes one path.
  4. Execution agent implements the fix.
  5. Test harness injects a simulated failure mid-execution.
  6. `StallDetector` fires, `ContextExtractor` autopsies, Wipe-and-Restart executes.
  7. Fresh agent completes the fix using the Anti-Pattern guardrail.
- **Assertion:** `python sort.py` exits `0`. The `.antigravity/scout-reports/` and `.antigravity/critic-reviews/` directories each contain at least one valid JSON file. The `SessionTracker` shows at least 2 sessions for this lineage (pre-wipe and post-wipe).

---

### Step 3: `EvalReporter.ts` — Structured Output

Create: **`src/test/evals/EvalReporter.ts`**

After all evals complete, this class generates:
1. A machine-readable `eval_results.json` in `.antigravity/evals/`.
2. A human-readable summary table printed to stdout.
3. An exit code: `0` if ALL evals pass, `1` if ANY eval fails.

```typescript
export class EvalReporter {
    /**
     * Formats and prints the eval results. Returns the process exit code.
     */
    public static report(results: EvalReport[]): number;
}
```

Example stdout output:
```
╔══════════════════════════════════════════════════════════════╗
║                 ANTIGRAVITY GOLDEN EVALS                    ║
╠══════════════════════════════════════════════════════════════╣
║ ✅ Eval 1: Deterministic Hot Path         [  2.3s] PASS     ║
║ ✅ Eval 2: Wipe-and-Restart Resilience    [ 47.1s] PASS     ║
║ ✅ Eval 3: Scope Box Boundary             [  1.8s] PASS     ║
║ ✅ Eval 4: Hitchhiker's Guide Retrieval   [  3.2s] PASS     ║
║ ✅ Eval 5: Full Lifecycle                 [112.4s] PASS     ║
╠══════════════════════════════════════════════════════════════╣
║ Result: 5/5 PASSED — Architecture Freeze LIFTED             ║
╚══════════════════════════════════════════════════════════════╝
```

### Step 4: CI/CD Guardrails

Modify `package.json` to gate all packaging behind the Golden Evals:

```json
{
  "scripts": {
    "eval:golden": "ts-node ./src/test/evals/golden.eval.ts",
    "prepackage": "npm run eval:golden",
    "package": "npx @vscode/vsce package --no-dependencies --skip-license"
  }
}
```

### Step 5: `.env.test` — Model Configuration

Create: **`.env.test`**

```env
# Golden Eval LLM Configuration
# Use a fast, cheap model to keep eval costs low while still testing real inference.
EVAL_MODEL_PROVIDER=gemini
EVAL_MODEL_ID=gemini-2.0-flash
EVAL_API_KEY=<your-key>

# Alternatively:
# EVAL_MODEL_PROVIDER=openai
# EVAL_MODEL_ID=gpt-4o-mini
# EVAL_API_KEY=<your-key>

# Eval runner settings
EVAL_SANDBOX_ROOT=.antigravity/evals
EVAL_TIMEOUT_DEFAULT_MS=120000
EVAL_CLEANUP_AFTER=true
```

The `AgentEvalRunner` reads this file to configure which model handles inference during eval runs. The key point: the model is real, the calls are real, but the cost per run is under $0.10.

---

## Hard Constraints

1. **Real API Usage.** The `eval:golden` script MUST use real network calls to an LLM. Mocked model responses defeat the entire purpose of agentic evaluation.
2. **Timeout Boundaries.** Each eval enforces a strict wall-clock timeout. If the agent is looping and the Orchestrator fails to intervene, the eval fails with `TIMEOUT_EXCEEDED`.
3. **No UI Bleed.** The Orchestrator MUST run completely headlessly during evals. No `DashboardWebview` updates, no `vscode.window.showInformationMessage()` calls. Guard all UI paths with an `isEvalMode` flag.
4. **Sandbox Isolation.** Each eval gets its own disposable directory. Evals MUST NOT read or write to the user's real workspace. One eval's failure must not contaminate another.
5. **Deterministic Assertions.** Assert on filesystem outcomes (file exists, file contains X, process exits 0), not on internal TypeScript variables or in-memory state.
6. **Process Assertions Where Required.** Eval 4 (Hitchhiker's Guide) asserts on process — the agent MUST have called the index tool. This is the exception to the "outcomes only" rule, because the *reason* the architecture exists is to enforce disciplined knowledge retrieval.
7. **Freeze Mandate is terminal.** Passing ALL 5 evals means the Architecture Freeze is officially lifted. Failing ANY eval means the Freeze remains in effect.

---

## Verification Plan

1. **Run the suite:** `npm run eval:golden` — all 5 evals pass with real LLM inference.
2. **Break it intentionally:**
   - Disable `StallDetector` (return `false` always). Eval 2 and Eval 5 MUST fail with a timeout.
   - Remove the Scope Box injection. Eval 3 MUST fail (agent modifies `Dashboard.tsx`).
   - Remove the Hitchhiker's Guide index injection. Eval 4 MUST fail (no tool call logged).
3. **Verify the pipeline:** `npm run package` executes the evals before building the `.vsix`. A failing eval blocks packaging.
4. **Cost check:** A full suite run should cost < $0.50 in API credits using `gemini-2.0-flash` or equivalent.

---

## Success Criteria

When this phase is complete:

- Running `npm run eval:golden` creates 5 isolated physical sandboxes, releases real agents with real LLM inference, and mathematically verifies their filesystem outputs.
- **Eval 2** definitively proves the Wipe-and-Restart pipeline can recover from a stalled, restricted state by injecting an Anti-Pattern and producing a working alternative.
- **Eval 3** definitively proves the Scope Box prevents Feature Spiderwebs.
- **Eval 4** definitively proves agents retrieve knowledge on-demand instead of hallucinating.
- **Eval 5** definitively proves the full Scout → Critic → Execute → Stall → Wipe → Recover lifecycle runs end-to-end.
- The eval suite is gated into the CI/CD pipeline so that **every future change is regression-protected**.
- **Once all 5 evals pass: The Architecture Freeze is permanently lifted. Phase 7 graphical and agentic expansion is authorized.**
