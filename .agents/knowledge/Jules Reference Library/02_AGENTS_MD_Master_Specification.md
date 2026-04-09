# AGENTS.md Master Specification

## The "README for Agents" (Context Continuity)
As systems expand beyond single-agent architectures, "Agentic Amnesia" becomes a critical failure point. When Jules clones the Antigravity Orchestration Hub repository into its cloud VM, it has ZERO awareness of your local Antigravity settings or recent system memories. 

`AGENTS.md` bridges this gap. It is an independent, community-driven open standard that Google Jules has natively adopted as the singular source of truth for repository configuration.

### How Jules Uses `AGENTS.md`
Upon startup, Jules automatically scans the root of the targeted repository for `AGENTS.md`. 
It uses this file to:
1. Understand the exact architectural patterns governing the codebase.
2. Determine how to build, compile, and test the code correctly within its VM.
3. Discover which tools and local agent sub-systems are available.

---

## Antigravity's Dynamic Injection Strategy
Because Antigravity runs locally (Tier 1) and Jules runs in the cloud (Tier 2), we can establish **Continuity** by having Antigravity *dynamically update* `AGENTS.md` before dispatching a Jules task.

**Workflow:**
1. Antigravity realizes it needs 60 agents to perform a codebase migration.
2. It compiles a "Hive Mind Context" (current active rules, linting configurations).
3. It `fs.writeFileSync()` this context locally into `AGENTS.md`.
4. It commits and pushes this to GitHub.
5. It invokes the 60 Jules tasks via the REST API.
6. Jules instances pull the repo, read the dynamically updated `AGENTS.md`, and inherit the exact same mindset as the local Antigravity Supervisor.

---

## `AGENTS.md` Required Structure

Your `AGENTS.md` must be highly structured. Here is the Antigravity Golden Standard Template:

```markdown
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
```

> [!IMPORTANT]
> Keep `AGENTS.md` less than 300 lines. Cloud agents have finite initial context windows. If the file is too long, Jules will exhaust its pre-computation budget before it even reads your prompt.
