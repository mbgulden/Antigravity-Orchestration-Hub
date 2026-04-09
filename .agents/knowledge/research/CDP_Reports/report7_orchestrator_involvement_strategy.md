# Report 7: Orchestrator Involvement Strategy — When to Watch vs. When to Act

## The Central Tension
You want the Orchestrator to be **proactive** (catching mistakes early, nudging scope shifts), but you don't want it to **hallucinate** from drowning in raw streaming data. This report establishes the exact rules for when the Orchestrator should read, when it should act, and how to prevent context window poisoning.

---

## The Three Involvement Tiers

### Tier 1: "Passive Sentinel" — File-Based Reporting (DEFAULT MODE)
**When**: 90% of the time. This is the bread-and-butter loop.

The Orchestrator does NOT read the live thought stream. Instead, it reads **structured artifacts** that Antigravity and Jules produce as outputs:

| Artifact Type | Source | What the Orchestrator Reads |
|:---|:---|:---|
| `walkthrough.md` | Antigravity (after completing a task) | Summary of changes made, files modified, tests run |
| `task.md` | Antigravity (ongoing) | TODO list with `[x]` / `[ ]` status |
| `implementation_plan.md` | Antigravity (before starting) | Proposed approach, file list, verification plan |
| Pull Request diff | Jules (after review) | Code changes, review comments, approval status |
| `.handoff_summary_*.md` | HandoffProtocol (on context overflow) | Session summary, remaining work, current state |
| Telemetry JSON | Supervisor Daemon `/api/telemetry` | Click counts, blocked commands, error rates |

**Why this works**: These artifacts are **compressed, structured, and purpose-built**. A walkthrough.md is ~2KB. The raw thought stream for the same work might be 500KB. By reading only artifacts, the Orchestrator stays at ~5% context utilization instead of 80%.

**How it "nudges"**: After reading an artifact, the Orchestrator evaluates:
1. Does the completed work match the original plan?
2. Are there scope deviations?
3. Should the next task be adjusted?

If yes, it writes a new `implementation_plan.md` or dispatches a corrective prompt via the Supervisor Daemon's `/api/dispatch` endpoint.

---

### Tier 2: "Active Monitor" — Summarized Stream Polling (TRIGGERED MODE)
**When**: Only during critical phases — initial architecture setup, complex refactors, or when a previous task failed.

Instead of reading the raw MutationObserver stream, the Orchestrator **periodically requests a compressed summary** using the existing `__autoAcceptGetVisibleConversationText(maxChars)` CDP function.

**The Pattern**:
```
Every 60 seconds during Active Monitor mode:
  1. Call CDP: window.__autoAcceptGetVisibleConversationText(4000)
     → Returns the last ~4000 chars of visible conversation
  2. Feed to local Qwen3-32B with a STRICT system prompt:
     "You are a Status Extractor. Given the following conversation fragment,
      output ONLY a JSON object: {status: 'on_track'|'drifting'|'stuck'|'error',
      current_action: string, concern: string|null}"
  3. If status === 'drifting' or 'stuck':
     → Orchestrator generates a corrective nudge
     → Injects it via CDP: cdpHandler.injectPrompt(nudge)
  4. If status === 'on_track':
     → Do nothing. Let the worker continue.
```

**Why this works**: The local Qwen3-32B model acts as a **lossy compressor**. It reduces 4000 chars of raw conversation into a 50-byte JSON status object. The Orchestrator's context window never sees the raw data — only the compressed status.

**Context budget**: ~200 tokens per poll × 60 polls/hour = ~12,000 tokens/hour. This is negligible.

---

### Tier 3: "Direct Intervention" — Live Stream Reading (EMERGENCY ONLY)
**When**: Only if Tier 2 detects `status: 'error'` three times in a row, or if the Orchestrator detects a critical file was deleted.

In this mode, the Orchestrator reads the full thought stream buffer from the Supervisor Daemon's SSE endpoint (`/api/stream`) for a maximum of 30 seconds, then disconnects.

**Hard constraints**:
- Maximum 30 seconds of live stream reading
- Maximum 16,000 tokens ingested
- After intervention, the Orchestrator MUST flush its working memory and return to Tier 1

---

## The Anti-Hallucination Architecture

### Strategy 1: Tiered Memory (Anthropic's "Context Engineering" Pattern)
```
┌─────────────────────────────────────────┐
│          Orchestrator Memory            │
│                                         │
│  ┌─────────────────────────────────┐    │
│  │  Persistent Knowledge (always)  │    │
│  │  - Project vision document      │    │
│  │  - Architecture decisions       │    │
│  │  - File structure map           │    │
│  │  Budget: ~4,000 tokens          │    │
│  └─────────────────────────────────┘    │
│                                         │
│  ┌─────────────────────────────────┐    │
│  │  Session Memory (current day)   │    │
│  │  - Today's completed tasks      │    │
│  │  - Active worker contracts      │    │
│  │  - Recent telemetry summary     │    │
│  │  Budget: ~8,000 tokens          │    │
│  └─────────────────────────────────┘    │
│                                         │
│  ┌─────────────────────────────────┐    │
│  │  Working Context (current task) │    │
│  │  - The specific artifact/report │    │
│  │  - The specific nudge needed    │    │
│  │  Budget: ~4,000 tokens          │    │
│  └─────────────────────────────────┘    │
│                                         │
│  Total budget: ~16,000 tokens           │
│  (out of 128K available)                │
│  Context utilization: ~12%              │
└─────────────────────────────────────────┘
```

### Strategy 2: Explicit Checkpointing
Every 30 minutes, the Orchestrator writes its current understanding to a `orchestrator_state.json` file:
```json
{
  "timestamp": "2026-04-08T21:30:00Z",
  "active_vision": "Building the Antigravity Dashboard mobile experience",
  "completed_phases": ["Phase 1: Static Server", "Phase 2: CDP Patching"],
  "active_phase": "Phase 3: Orchestrator Integration",
  "active_workers": [
    {"id": "w-001", "role": "Frontend", "status": "coding", "last_seen": "2m ago"}
  ],
  "pending_decisions": ["Should we use WebSocket or SSE for mobile push?"],
  "risk_flags": []
}
```

If the Orchestrator's context window resets (model restart, crash, etc.), it reads this file to instantly restore coherence.

### Strategy 3: The "Judge" Pattern
For any nudge that affects scope or architecture, route the Orchestrator's proposed nudge through a **second, independent model call** (the "Judge") that evaluates:
- "Is this nudge grounded in the actual artifacts, or is the Orchestrator hallucinating?"
- "Does this nudge contradict a previous decision?"

Only if the Judge approves does the nudge get injected via CDP.

---

## Summary Decision Matrix

| Situation | Tier | What Orchestrator Reads | How It Acts |
|:---|:---|:---|:---|
| Worker coding normally | Tier 1 | Walkthroughs, task.md | Does nothing |
| Worker completes a task | Tier 1 | walkthrough.md | Evaluates, queues next task |
| Worker seems slow/stuck | Tier 2 | 4KB conversation summary | Generates status JSON, maybe nudges |
| Worker hit a critical error | Tier 3 | 30 sec live stream | Direct intervention, then flush |
| You message from phone | Tier 1 | Your message only | Decomposes into tickets, dispatches |
| Scope pivot from you | Tier 1 | Your new vision doc | Halts workers, re-plans, re-dispatches |
