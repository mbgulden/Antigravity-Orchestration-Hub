# Phase 4 Implementation Plan: Handoff Vector Logging (Report 5.4)

**Goal**: Seamlessly inject the Swarm's deductive reasoning and decision history into GitHub Jules so it inherits full context before spawning a remote session, preventing "amnesia" between worker nodes.

## 1. Modifying the Orchestrator Yield Contract
Currently, Agents just hit the curl endpoint when done. If they don't explicitly track their reasoning, the resulting context handoff to Jules is entirely dependent on the tiny original instruction string.

### [MODIFY] `.agents/skills/swarm_orchestrator/SKILL.md`
- Implement a rigid requirement under the `The Yield Contract` section: Agents MUST dump their deductive thoughts and discovered edge cases to `.agents/artifacts/decision_log.md` immediately before executing the Webhook.

## 2. Dynamic Payload Construction 
When the TypeScript backend orchestrates a Jules spin-up, it currently only passes `contract.taskDescription`.

### [MODIFY] `src/engine/JulesExecutor.ts`
- Enhance the `_executeShellCommand` workflow inside `execute()`.
- Check for `.agents/artifacts/decision_log.md`.
- Read and append this text directly to the CLI payload.
- Scrub the combined payload using `.replace(/\n/g, ' ')` and `.replace(/"/g, '\\"')` to ensure Windows OS Shell `exec` doesn't shatter the command string on newlines or quotes.
- Wipe the `decision_log.md` clean after ingestion to prevent polluting future isolated sessions.

I am executing these modifications directly as requested.
