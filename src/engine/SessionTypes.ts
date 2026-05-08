import type { PersonaId } from './PersonaTypes';

/**
 * SessionTypes.ts — LangGraph Reducer State Definitions
 *
 * Defines the strict, deterministic state schema for the Antigravity
 * Session State Machine. These types form the mathematical foundation
 * that replaces conversational routing with structured, ID-based
 * execution tracking.
 *
 * Design rationale:
 * - `SessionState.reducerState` is the structured diagnostic payload
 *   consumed by the Intervention Persona for data-driven failure
 *   analysis. It is NOT a conversation log — it is a mathematical
 *   snapshot of execution health.
 * - `SessionAction` is append-only: once recorded, actions are
 *   immutable. The reducer derives its snapshot from the latest action.
 * - The `status` enum follows a finite state machine: active → stalled
 *   → intervention → completed|failed. No backwards transitions.
 */

/**
 * Represents a discrete action taken during a session tick.
 * These form the append-only execution trace — immutable once recorded.
 */
export interface SessionAction {
    /** The orchestrator tick number when this action was executed */
    tick: number;
    /** Unix epoch ms timestamp of the action */
    timestamp: number;
    /** Human-readable label of the action attempted (e.g., "file_edit", "compile") */
    action: string;
    /** The target of the action (e.g., file path, command string) */
    target: string;
    /** Whether the action succeeded or errored */
    result: 'success' | 'error';
    /** If result is 'error', the diagnostic detail string */
    errorDetail?: string;
}

/**
 * The structured diagnostic snapshot derived from the action log.
 * This is the "reducer output" — a pre-computed summary that the
 * Intervention Persona reads instead of parsing raw logs.
 */
export interface ReducerSnapshot {
    /** The most recent action label */
    lastAction: string;
    /** The most recent action target */
    lastTarget: string;
    /** Classified error type (e.g., "compile_error", "timeout"), null if healthy */
    errorType: string | null;
    /** Raw error message from the last failure, null if healthy */
    errorMessage: string | null;
    /** Number of consecutive retries of the same failing action */
    attemptCount: number;
    /** Consecutive orchestrator ticks with zero progress */
    stallTicks: number;
    /** Cumulative tokens consumed by this session */
    tokensBurned: number;
}

/**
 * The core session state object. Each task gets exactly one SessionState,
 * persisted to disk and identified by a UUID. This is the single source
 * of truth for a task's execution lifecycle.
 *
 * Status transitions follow a strict FSM:
 *   active → stalled (via stallTicks >= 2)
 *   stalled → intervention (via explicit trigger)
 *   active → intervention (via explicit trigger)
 *   active → halted (via operator InterventionManager)
 *   stalled → halted (via operator InterventionManager)
 *   halted → superseded (via Architectural Spire replacement)
 *   halted → active (via Wipe-and-Restart after Halt and Amend)
 *   intervention → completed | failed (via resolution)
 *   active → completed | failed (via resolution)
 *   stalled → completed | failed (via resolution)
 */
export interface SessionState {
    /** UUID v4 generated at task initialization */
    sessionId: string;
    /** Links back to AgentContract.threadId for Swarm correlation */
    contractThreadId: string;
    /** The agent's assigned persona — must be a valid registered PersonaId */
    agentRole: PersonaId;
    /** Current lifecycle status — follows strict FSM transitions */
    status: 'active' | 'stalled' | 'intervention' | 'halted' | 'completed' | 'failed' | 'superseded';

    /** Append-only log of discrete actions taken during this session */
    actionLog: SessionAction[];

    /** The structured diagnostic payload — pre-computed reducer output */
    reducerState: ReducerSnapshot;

    /** Unix epoch ms when the session was created */
    createdAt: number;
    /** Unix epoch ms of the last state mutation */
    updatedAt: number;
    /** Unix epoch ms when the session was resolved, null if still active */
    resolvedAt: number | null;
}
