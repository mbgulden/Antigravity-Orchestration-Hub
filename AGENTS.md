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
