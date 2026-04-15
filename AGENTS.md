# Antigravity Orchestration Hub - Agent Directives

## Codebase Orientation
- **Framework**: TypeScript / Antigravity IDE Extension.
- **Styling**: ESBuild, strict TypeScript compilation constraints (`noEmit`).
- **Core Architecture**: The application operates via a Native WebSocket Backdoor (`CDPHandler.ts`) on Port 5005. DO NOT ATTEMPT TO RE-IMPLEMENT HTTP POLLING.

## Build & Test Instructions 
*Jules must execute these before verifying its code changes.*
- **Install**: `npm install`
- **Compile**: `npm run compile`
- **Package**: `npx @vscode/vsce package --no-dependencies --skip-license`

## Rules of Engagement (Hard Rules)
1. Do not use generic colors; all UIs must adhere to the Antigravity glassmorphic design token system.
2. **Never** rewrite `package.json` dependencies without human approval.
3. If altering execution loops, ensure `OrchestratorAgent.ts` or `SwarmOrchestrator.ts` continues to respect the `BudgetManager` token limits.

## Known Agent Counterparts
- **Antigravity CLI**: Used locally; do not attempt to invoke it from the cloud VM.
- **Supervisor Daemon**: Runs on `http://127.0.0.1:5001`. Assume the Daemon handles global state. 

---

## Superpowers Tool Translation Contract 
*(Reconciling imported Superpowers skills with Antigravity Native Tools)*

The Superpowers methodology (`.agents/skills/`) instructs you to use specific processes and tools. Some of these are conceptual or legacy names. Map them to your available tools as follows:

- **Task Tracking/Dashboard Updates (`docs/plans/task.md` or `TodoWrite`)** 
  → You MUST use `write_to_file` or `replace_file_content` targeting `.agents/artifacts/swarm_dashboard.md`. It tracks both single flows and multi-agent flows.
- **Task Boundaries (`task_boundary`)** 
  → This is a cognitive boundary for sequential execution. Enforce it by completing a task, running verifications, logging changes to your dashboard, and THEN beginning the next task.
- **Code Outlines (`viewFileOutline` or semantic search)** 
  → Use `grep_search` to map symbols or `view_file` to read the first 100 lines for context.
- **File Edits**
  → Strictly use `replace_file_content` (for contiguous blocks) or `multi_replace_file_content` (for scattered edits). Do not use parallel partial-edit tools.
- **Validation Execution (`mcp_run_command`)**
  → Map this to your native `run_command` tool.

## Execution Models (Swarm vs Single-Flow)
By default, the imported Superpowers skills assume a **Single-Flow Execution Model** (sequential, one task at a time, no parallel subagents). 
- **EXCEPTION:** If the `swarm_orchestrator` skill is invoked or the `/swarm` instruction is active, the Master Orchestrator takes over and multi-agent dispatch is permitted for task completion.

## Verification-Before-Completion Discipline
No completion claims are allowed without running verification commands. Never say "This is fixed" unless a test suite, linter, or manual UI verification string exists perfectly mapping the fix.
