# Phase 5: Autonomous Intelligence Layer

## Overview
This phase extracts the unfulfilled features revolving around true autonomy (freeing the IDE from manual "continue" clicks and expensive API reliance). It implements the standalone Brain derived from `Report 8`.

## Actionable Capabilities & Workflows

### 1. Local Brain Routing (`ModelRouter.ts`)
**The Problem**: Breaking down Megaprompts directly costs physical money via the Gemini API endpoints. 
**The Execution**:
- Construct the `ModelRouter.ts` schema to act as an OpenAI-compatible translation layer.
- Ensure all underlying prompt extraction and token evaluations route to local inference instances (specifically the targeted `Qwen-3-Coder-32b` or `DeepSeek` clusters spanning the Proxmox Sovereign node setup via `http://gpu-server:8000`).
- Fall back to Gemini native API only if the specific semantic complexity score strictly exceeds local bounds.

### 2. The Orchestrator Agent Loop (`OrchestratorAgent.ts`)
**The Problem**: The user currently has to babysit the Antigravity instance. The extension is purely reactive, responding only to user prompts and manual invocation.
**The Execution**:
- Initialize a persistent background ticker ticking every 60 seconds (`OrchestratorAgent.tick()`).
- The ticker will evaluate the current Swarm state by utilizing the "Tiered Visibility" heuristic:
   - **Tier 1**: Scan physical workspace `.md` summaries without pulling active context.
   - **Tier 2**: Use the Native Backdoor port recursively to trigger `__autoAcceptGetVisibleConversationText()` out of the DOM to evaluate active agent stalling/loops.
- If it detects "drifting" (looping or stagnation), it securely dispatches an autonomous Nudge via `SwarmOrchestrator.dispatchHeadlessMegaprompt()`, actively rescuing stuck UI instances without human supervision.
