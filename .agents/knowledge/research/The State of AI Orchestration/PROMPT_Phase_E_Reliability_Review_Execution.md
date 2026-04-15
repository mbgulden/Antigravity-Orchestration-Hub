# EXECUTION PROMPT: Phase E — Reliability Review and Grading (The Exit Criteria)

> **Source Blueprint:** [16_Phase_E_Reliability_Review_and_Grading.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/16_Phase_E_Reliability_Review_and_Grading.md)

---

## Objective

You are executing **Phase E**: The final phase of the Antigravity Architecture Freeze. 

We have architected a system of immense potential (Context Culling, Wipe-and-Restart, Scout-Critic Dynamics), but the brutal reality is that we must mathematically verify that a single automated, fully autonomous loop can execute from start to finish without breaking.

**We are not building a gambling machine where we hit `Enter` and pray the context doesn't explode.** We are building a deterministic factory that produces immense, overwhelming, consistent value.

The output of this Phase is the **Golden Test Suite**. You must build the automated grading engine that proves the orchestrator is ready. No UI features, visual tabs, or Phase 7 work are permitted until the factory floor runs flawlessly.

---

## The Grading Rubric (The Exit Criteria)

To exit the Architecture Freeze, the engine must autonomously pass this end-to-end simulated lifecycle. You will write the automated integration test that enforces this:

1. **The Trigger:** The test harness supplies a poorly scoped intention (`"Build a python script for this thing."`).
2. **The Scout Check:** The orchestrator correctly spawns a Jules session via the `SCOUT-EXPLORER` persona. Jules uses the dynamic `index_query` tool to retrieve relevant architecture laws from `.agents/knowledge/` and drafts 3 branching plans (creating a `ScoutReport.json`).
3. **The Critic Pass:** The Antigravity local `CRITIC-VALIDATOR` agent reads the 3 plans, refutes two of them as violating the index laws, isolates the single "Hot Path", and issues a `CriticReview.json`.
4. **The Action:** The execution begins on a fresh, tracked Session ID on the validated Hot Path.
5. **The WIPE Simulation:** The test harness injects a simulated failure (e.g., throwing a mock dependency error). The Orchestrator's `StallDetector` MUST immediately freeze the session, extract the state via `ContextExtractor`, wipe the context window clean, and start a fresh Session ID injecting the newly extracted learning. The task then successfully concludes.

---

## What You Must Build

### Step 1: `SwarmGoldenTestSuite.ts` (The Verification Runner)

Create: **`src/test/SwarmGoldenTestSuite.ts`**

This is not a traditional unit test. It is a full E2E execution trace engine that runs headless orchestrations and asserts the state machine transitions exactly as designed.

```typescript
export class SwarmGoldenTestSuite {
    public async evaluateEndToEndLifecycle(): Promise<TestReport>;
    public async injectMockFailure(threadId: string, mockErrorStr: string): Promise<void>;
}
```

### Step 2: `run_golden_tests.sh` (or `.ps1`)

Create the automation wrapper script that will gate all future deployment or packaging operations.

> **Jules' Final Audit Rule:** Following DeepMind's doctrine, this grading rubric cannot be a one-time manual verification. It must be a continuous automated test. You must build a verification script that executes 5 standard tasks (e.g., "Fix CSS bug", "Generate simple Python script") completely headless.

If the Orchestrator fails to handle an injected failure and route it correctly during this test suite, the build MUST fail. If you do not automate this evaluation, the next feature added will silently break the orchestration loop, and you will be back at square one.

### Step 3: CI/CD Packaging Gate

Modify `package.json` to enforce the run of the golden test suite before any VSIX packaging is allowed.

```json
  "scripts": {
    "test:golden": "ts-node ./src/test/SwarmGoldenTestSuite.ts",
    "package": "npm run test:golden && npx @vscode/vsce package --no-dependencies --skip-license"
  }
```

---

## Hard Constraints

1. **Freeze Mandate is terminal.** Passing this phase means the Architecture Freeze is officially lifted.
2. **Deterministic Assertions.** The golden tests must assert exact lineage records: `ScoutReport.json` exists -> `CriticReview.json` exists -> Wipe triggered -> Anti-Pattern logged. 
3. **Budget Manager bypass.** The golden tests should use simulated LLM APIs (mock classes) for the inner logic, returning predefined deterministic responses, so that running the test suite locally 50 times a day does not burn $20 in API credits. Only test the Orchestrator State Machine routing, not the actual LLM IQ.
4. **No brittle delays.** The test suite should rely on deterministic state event emitting, not `setTimeout` sleeps. 

---

## Verification Plan

1. **Test the Test Harness:** Run `npm run test:golden`. It should execute perfectly in under 15 seconds (using mocked model streams).
2. **Break it intentionally:** Modify `StallDetector.ts` to return `false` always. Re-run `npm run test:golden`. The test must explicitly catch the stalling failure and aggressively exit with an error. 
3. **Verify the Pipeline:** Run `npm run package`. It should execute the golden tests before building the `.vsix`.

---

## Success Criteria

- The grading rubric executes end-to-end automatically.
- A simulated wipe-and-restart accurately triggers inside the test environment.
- Any architectural modification moving forward is protected against regression by this Golden Suite.
- **The Architecture Freeze is officially lifted. You are authorized to resume Phase 7 graphical and agentic expansion.**
