# Phase 5 Implementation Plan: SQLite State Unification (Report 5.5)

**Goal**: Deprecate the brittle reliance on `VSCode.GlobalState` or `fs.writeFileSync` inside `.antigravity/autoContinueStats.json`. All telemetry, tracking stats, and budget logic must be directly proxied into the Python Supervisor Daemon's robust `swarm_state.db` SQLite engine.

## 1. Architectural Adjustments

### [MODIFY] `supervisor_daemon.py` (Python SQLite Backend)
- **Database Bootstrapping**: Inside `init_database()`, we will spin up a new `stats` table containing `(files, commands, recoveries, handoffs, lastResetDate, budgetCumulativeTokens, budgetWindowStart)`.
- **API endpoints**:
  - `GET /api/stats` to retrieve the active SQLite state.
  - `POST /api/stats/increment` to bump counter fields natively within SQL (`UPDATE stats SET {category} = {category} + 1`).
  - `POST /api/stats/budget` to track the token budget securely.

### [MODIFY] `src/state/StateManager.ts` (TypeScript Frontend)
- **Deprecating JSON/GlobalState**: We will obliterate the `_saveStats()`, `_getInitializedStats()`, and `_getWorkspaceDataPath()` logic.
- **Node `http` Fetch Proxies**: We will implement asynchronous proxy dispatchers that shoot telemetry across to `http://127.0.0.1:5001/api/stats/increment` whenever the core engine logs an action.
- **Optimistic State Tracking**: Because downstream core engines rely on a synchronous `getStats()` accessor method, `StateManager` will hold an optimistic memory cache synced from the SQLite daemon during class `constructor()` initiation and updated seamlessly in the background to ensure we don't break strict `Promise` chains downstream.

I am executing these modifications directly as requested.
