# Part 13: Phase B - Persona Scouts and Strict Scoping

## The 30 Persona Limit
We will heavily restrict "Agent Personalities" to a tracked repository of highly scoped `System Prompts` capped at a maximum of 30 specialized roles (e.g., `SEC-OPS-AUDITOR`, `UI-REFACTOR`, `CORE-LOGIC-PLANNER`). 
*   **Why:** Rather than having "Jules" or "Antigravity", a single conversation will be strictly governed by the persona required for that task slot. This prevents "Feature Spiderwebs", where a generic agent attempts to touch 12 different files across 4 unrelated domains.

## The Scout-Critic Dynamic

### The Scout (Jules)
Because Jules possesses the velocity to generate 10,000 code lines in a minute, Jules should be tasked with peering into the future without committing to the present.
*   **Deep Branching:** When a cross-roads is reached, Jules (operating as a `SCOUT` persona) explores branching potentials. It tests the viability of the three main paths, follows them down, and returns the summarized results.
*   **Avoiding Commit Chaos:** Scout work is fundamentally isolated. The Scout does not push changes to `main` and avoids massive GitHub conflicts. It exists purely to retrieve data from the future state of an architectural decision.

### The Critic (Antigravity)
The local agent, running natively with terminal access, acts as the ultimate filter.
*   **Validation:** Antigravity takes Jules' summarized research, refutes it, confirms it, or tests pieces of it locally to verify if it constitutes the true `Hot Path`. 
*   **Solidification:** Only after the Critic challenges the Scout's assumption (confirming the feature is possible and stable) is the code authorized for the primary implementation plan.

## Strict Scoping for Jules
To prevent runaway generations, the prompt payload sent to Jules must contain a hard "Scope Box". If Jules begins outputting data that violates the parameters of the Scope Box (e.g., refactoring `App.tsx` when tasked to plan `SyncEngine.ts`), the Orchestrator will slice the output and trigger a contextual rewind.
