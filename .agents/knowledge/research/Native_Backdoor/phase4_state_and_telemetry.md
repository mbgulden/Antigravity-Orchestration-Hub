# Phase 4: State & Telemetry Hardening

## Overview
With the Native Backdoor secured, the next logical step is to harden the execution and memory layers of the Orchestration Hub. This phase extracts the unrealized concepts from previous reports (`Report 5.1`, `Report 5.4`, `Report 5.5`) focused on deterministic process yielding and state unification.

## Actionable Capabilities & Workflows

### 1. Webhook Yield API (`Report 5.1`)
**The Problem**: The system currently relies on watching the filesystem for the `[SYS_YIELD]` token. This is brittle, subject to race conditions and "ghost halts".
**The Execution**:
- Destroy the `watchdog.events.FileSystemEventHandler` in the Python Daemon.
- Establish the native `/api/yield` Webhook endpoint. 
- Rewrite the `SKILL.md` payload templates to strictly mandate that Agents invoke `curl -X POST http://127.0.0.1:5001/api/swarm/yield` natively to explicitly signal task completion, completely eliminating timeout guesswork.

### 2. SQLite State Unification (`Report 5.5`)
**The Problem**: Statistical tracking, budget management, and metrics are currently stored in basic flat JSON (`VSCode.GlobalState` or `autoContinueStats.json`). This violates Zero-Trust concurrent execution.
**The Execution**:
- Deprecate flat files. 
- Initialize a `stats` SQLite table within `swarm_state.db` on the Python backend.
- Introduce `StateManager.ts` to dispatch optimistic state increments (`POST /api/stats/increment`) seamlessly to the backend, enabling massive Swarm scale without write-locks.

### 3. Handoff Vector Logging (`Report 5.4`)
**The Problem**: When the Hub spins up remote tasks (like a headless Jules session), the reasoning logic is lost. Only the final task description survives the handoff.
**The Execution**:
- Enforce the "Orchestrator Yield Contract". Agents must dump their context string to `.agents/artifacts/decision_log.md` prior to executing the Yield CURL webhook.
- The `JulesExecutor.ts` will parse this `decision_log.md` and append the memory stream directly into the external CLI payload, guaranteeing fluid cross-environment reasoning.
