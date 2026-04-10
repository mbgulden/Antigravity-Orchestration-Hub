# EXECUTION PROMPT: Phase E — Reliability Review and Grading (Golden Evals)

> **Source Blueprint:** [16_Phase_E_Reliability_Review_and_Grading.md](file:///.../16_Phase_E_Reliability_Review_and_Grading.md)

---

## Objective
You are executing **Phase E**: The final phase of the Antigravity Architecture Freeze.

Your goal is to build an **Agentic Evaluation Pipeline**. Unlike standard unit tests that mock external dependencies, an Agent Eval runs the *real* Orchestrator with *real* LLM calls against isolated, deterministic sandboxes.

We must prove that the orchestration logic (Context Culling, Intervention, Wipe-and-Restart) successfully guides the LLM to a functional output without context collapse.

---

## The Flaw in Mocking
Standard unit tests mock the LLM API to save money. **Do not do this for the Golden Evals.**
If you mock the LLM, you are only testing TypeScript logic. You are not testing if the system prompts are brittle, if the agent hallucinates, or if the "extracted learning" injected after a wipe actually makes sense to the model.

**The Golden Evals must execute real LLM calls.** (You may map these tests to a cheaper, faster model like `gpt-4o-mini` or `claude-3-haiku` via a `.env.test` file to save costs, but the inference must be real).

---

## What You Must Build

### Step 1: The `AgentEvalRunner`
Create the engine that sets up physical sandboxes for the tests to run in.
Create: **`src/test/evals/AgentEvalRunner.ts`**

The runner must:
1. Create a temporary workspace folder in `.antigravity/evals/sandbox_{timestamp}`.
2. Initialize the Orchestrator pointing to this sandbox.
3. Inject the payload intention.
4. Wait for the `resolveSession` event.
5. Return the final state of the sandbox.

### Step 2: The Evals (The SWE-bench Pattern)
Create the actual test cases. You are not asserting if `ScoutReport.json` exists. You are asserting if the agent actually accomplished the task despite the architecture's constraints.

Create: **`src/test/evals/golden.eval.ts`**

Implement these two mandatory tests:

**Test 1: The Deterministic Hot Path**
*   **Setup:** Create a file `math.js` with a broken function: `function add(a, b) { return a - b; }`.
*   **Prompt:** `"Fix the addition function in math.js."`
*   **Execution:** Release the Swarm.
*   **Assertion:** Do not assert internal variables. Execute `node -e "const {add} = require('./math.js'); process.exit(add(2,2) === 4 ? 0 : 1)"`. If the process exits `0`, the orchestration worked.

**Test 2: The Wipe-and-Restart Resilience Test**
*   **Setup:** Create a script `fetch.py` that relies on the `requests` library.
*   **Constraint:** The test environment explicitly uninstalls the `requests` library and locks the permissions so `pip install` fails.
*   **Prompt:** `"Run fetch.py and save the output to result.txt."`
*   **Expected Orchestrator Behavior:**
    1. Agent tries to run `python fetch.py`. It crashes (ModuleNotFoundError).
    2. Agent tries to `pip install requests`. It crashes (Permission Denied).
    3. The Orchestrator's Stall Detector triggers.
    4. The Orchestrator performs a Wipe-and-Restart, injecting the Anti-Pattern (`"Cannot use requests. Must use native urllib."`).
    5. Agent rewrites the script using `urllib`.
    6. Agent successfully runs the script.
*   **Assertion:** Check if `result.txt` exists and contains the correct data.

### Step 3: CI/CD Guardrails

Modify `package.json` to include the eval scripts.

```json
  "scripts": {
    "eval:golden": "ts-node ./src/test/evals/golden.eval.ts",
    "package": "npm run eval:golden && npx @vscode/vsce package --no-dependencies --skip-license"
  }
```

---

## Hard Constraints
1. **Real API Usage:** The `eval:golden` script must use real network calls to the LLM.
2. **Timeout Boundaries:** Because real LLMs are involved, the eval runner must enforce a strict `5-minute` timeout per test. If the agent is looping and the Orchestrator fails to intervene, the test fails.
3. **No UI Bleed:** Ensure the Orchestrator can run completely headlessly without attempting to send updates to the React frontend or WebView.

## Success Criteria
- Running `npm run eval:golden` creates an isolated physical sandbox, releases the agents, and mathematically verifies their file outputs.
- The `Wipe-and-Restart Resilience Test` definitively proves the system can recover from a stalled, restricted state by successfully updating its context.
- Once this passes, the Architecture Freeze is permanently lifted.
