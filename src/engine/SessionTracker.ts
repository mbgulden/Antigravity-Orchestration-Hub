import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import type { SessionState, SessionAction, ReducerSnapshot } from './SessionTypes';
import type { PersonaId } from './PersonaTypes';

/**
 * SessionTracker — Deterministic Session State Machine
 *
 * Manages the full lifecycle of session state objects: creation, action
 * recording, stall detection, intervention triggering, and resolution.
 *
 * Design rationale:
 * - Uses async I/O (fs.promises) throughout to avoid Extension Host blocking.
 * - Persists each session as an individual JSON file under
 *   `.agents/sessions/{sessionId}.json`, enabling offline inspection and
 *   Supervisor Daemon integration without round-tripping through vscode APIs.
 * - The in-memory cache (`_sessions`) avoids redundant disk reads during
 *   hot orchestration loops. Disk is the source of truth on cold start.
 * - `recordAction` re-derives the reducer snapshot on every call. This is
 *   intentional: the reducer is a pure function of the latest action state,
 *   not an accumulated aggregation.
 */
export class SessionTracker {
    /** In-memory session cache keyed by sessionId */
    private readonly _sessions: Map<string, SessionState> = new Map();

    /** Absolute path to the sessions persistence directory */
    private readonly _sessionsDir: string;

    /**
     * Creates a SessionTracker bound to a workspace root.
     *
     * @param workspaceRoot - Absolute path to the workspace root directory.
     *   Sessions will be persisted under `{workspaceRoot}/.agents/sessions/`.
     */
    constructor(workspaceRoot: string) {
        this._sessionsDir = path.join(workspaceRoot, '.agents', 'sessions');
    }

    /**
     * Initializes the persistence directory. Must be called before any
     * session operations to ensure the filesystem is ready.
     *
     * Why a separate init instead of constructor work:
     * - Constructor cannot be async, and we mandate async I/O.
     * - Allows the caller to handle directory creation failures gracefully.
     */
    public async initialize(): Promise<void> {
        try {
            await fs.promises.mkdir(this._sessionsDir, { recursive: true });
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            console.error(`[SessionTracker] Failed to create sessions directory: ${message}`);
            throw err;
        }
    }

    /**
     * Creates a new session with a fresh UUID and base reducer state.
     *
     * Why we generate the UUID here instead of accepting one:
     * - Guarantees uniqueness within the tracker's lifecycle.
     * - Prevents accidental session ID collisions from external callers.
     *
     * @param contractThreadId - The AgentContract.threadId this session tracks.
     * @param agentRole - The agent's assigned role (e.g., "UI-REFACTOR").
     * @returns The newly created SessionState, already persisted to disk.
     */
    public async createSession(
        contractThreadId: string,
        agentRole: PersonaId
    ): Promise<SessionState> {
        const now = Date.now();
        const sessionId = crypto.randomUUID();

        const baseReducer: ReducerSnapshot = {
            lastAction: '',
            lastTarget: '',
            errorType: null,
            errorMessage: null,
            attemptCount: 0,
            stallTicks: 0,
            tokensBurned: 0,
        };

        const session: SessionState = {
            sessionId,
            contractThreadId,
            agentRole,
            status: 'active',
            actionLog: [],
            reducerState: baseReducer,
            createdAt: now,
            updatedAt: now,
            resolvedAt: null,
        };

        this._sessions.set(sessionId, session);
        await this._persistSession(session);
        return session;
    }

    /**
     * Records a discrete action into the session's append-only log and
     * re-derives the reducer snapshot.
     *
     * Reducer logic:
     * - If the action errored AND matches the previous action+target, the
     *   `attemptCount` increments (same failure repeating = retry loop).
     * - If the action errored on a NEW target, `attemptCount` resets to 1.
     * - Successful actions reset `attemptCount` to 0 and clear error state.
     *
     * @param sessionId - The session to record the action against.
     * @param action - The discrete action to append.
     * @param currentTokensBurned - The cumulative token count to snapshot.
     * @throws Error if the session does not exist.
     */
    public async recordAction(
        sessionId: string,
        action: SessionAction,
        currentTokensBurned: number
    ): Promise<void> {
        const session = this._getSessionOrThrow(sessionId);

        // Append to the immutable action log
        session.actionLog.push(action);

        // Re-derive reducer snapshot from this action
        const prev = session.reducerState;
        const isRepeatedError =
            action.result === 'error' &&
            prev.lastAction === action.action &&
            prev.lastTarget === action.target;

        session.reducerState = {
            lastAction: action.action,
            lastTarget: action.target,
            errorType: action.result === 'error'
                ? this._classifyError(action.errorDetail)
                : null,
            errorMessage: action.result === 'error'
                ? (action.errorDetail ?? 'Unknown error')
                : null,
            attemptCount: action.result === 'error'
                ? (isRepeatedError ? prev.attemptCount + 1 : 1)
                : 0,
            stallTicks: prev.stallTicks, // Stall ticks managed separately
            tokensBurned: currentTokensBurned,
        };

        session.updatedAt = Date.now();
        await this._persistSession(session);
    }

    /**
     * Increments the stall tick counter for a session. When stallTicks
     * reaches the threshold (>= 2), the session transitions to 'stalled'.
     *
     * Why >= 2: A single tick with no progress can be legitimate (e.g.,
     * waiting for a long compile). Two consecutive idle ticks indicate
     * the agent is genuinely stuck.
     *
     * @param sessionId - The session to mark as potentially stalled.
     * @throws Error if the session does not exist.
     */
    public async markStalled(sessionId: string): Promise<void> {
        const session = this._getSessionOrThrow(sessionId);

        session.reducerState.stallTicks += 1;

        if (session.reducerState.stallTicks >= 2 && session.status === 'active') {
            session.status = 'stalled';
        }

        session.updatedAt = Date.now();
        await this._persistSession(session);
    }

    /**
     * Freezes a session into the 'intervention' state. This is the
     * explicit signal to the Intervention Persona that human or
     * supervisor review is required.
     *
     * The session's reducer snapshot is preserved as-is at the moment
     * of intervention, providing a clean diagnostic payload.
     *
     * @param sessionId - The session to freeze.
     * @returns The frozen SessionState for the Intervention Persona to consume.
     * @throws Error if the session does not exist.
     */
    public async triggerIntervention(sessionId: string): Promise<SessionState> {
        const session = this._getSessionOrThrow(sessionId);

        session.status = 'intervention';
        session.updatedAt = Date.now();
        await this._persistSession(session);

        // Return a defensive copy so the caller cannot mutate our state
        return { ...session, reducerState: { ...session.reducerState } };
    }

    /**
     * Resolves a session with a terminal outcome. Sets the resolvedAt
     * timestamp and transitions the status to its final state.
     *
     * @param sessionId - The session to resolve.
     * @param outcome - Terminal outcome: 'completed', 'failed', or 'superseded'.
     *   'superseded' means the session was architecturally valid but replaced
     *   by a higher-order scope change from the operator.
     * @throws Error if the session does not exist.
     */
    public async resolveSession(
        sessionId: string,
        outcome: 'completed' | 'failed' | 'superseded'
    ): Promise<void> {
        const session = this._getSessionOrThrow(sessionId);

        const now = Date.now();
        session.status = outcome;
        session.updatedAt = now;
        session.resolvedAt = now;
        await this._persistSession(session);
    }

    /**
     * Halts a session due to an operator-initiated intervention.
     * Transitions the session to the 'halted' state. The tick() loop
     * must never attempt to un-halt or nudge a halted session.
     *
     * Only InterventionManager should call this method. Once halted,
     * the session can only move to 'superseded' (Architectural Spire)
     * or be wiped and restarted (Halt and Amend).
     *
     * @param sessionId - The session to halt.
     * @param reason - Human-readable reason for the halt (persisted to lineage).
     * @returns The halted SessionState for logging.
     * @throws Error if the session does not exist.
     */
    public async haltSession(sessionId: string, reason: string): Promise<SessionState> {
        const session = this._getSessionOrThrow(sessionId);

        session.status = 'halted';
        session.updatedAt = Date.now();
        await this._persistSession(session);

        console.log(`[SessionTracker] Session ${sessionId} halted: ${reason}`);
        return { ...session, reducerState: { ...session.reducerState } };
    }

    /**
     * Retrieves a session by its ID. Returns null if the session does
     * not exist in memory.
     *
     * Note: This does NOT load from disk. For cold-start scenarios,
     * a loadFromDisk() method would be needed (future Phase B work).
     *
     * @param sessionId - The session ID to look up.
     * @returns The SessionState or null if not found.
     */
    public getSession(sessionId: string): SessionState | null {
        return this._sessions.get(sessionId) ?? null;
    }

    /**
     * Returns all sessions that are still in-flight (active or stalled).
     *
     * Used by OrchestratorAgent's tick loop to iterate over sessions
     * that need stall detection and progress evaluation. Excludes
     * terminal states (completed, failed) and frozen states (intervention).
     *
     * @returns Array of active/stalled SessionState objects.
     */
    public getActiveSessions(): SessionState[] {
        const active: SessionState[] = [];
        for (const session of this._sessions.values()) {
            if (session.status === 'active' || session.status === 'stalled') {
                active.push(session);
            }
        }
        return active;
    }

    /**
     * Reverse-lookup: finds the session associated with a contract thread ID.
     *
     * Why this exists instead of using sessionId everywhere:
     * - SwarmOrchestrator and BudgetManager track by contractThreadId.
     * - This bridge lets the OrchestratorAgent correlate contract-level
     *   events with session-level state without a separate mapping table.
     *
     * @param contractThreadId - The AgentContract.threadId to look up.
     * @returns The matching SessionState, or null if no session tracks this contract.
     */
    public getSessionByContract(contractThreadId: string): SessionState | null {
        for (const session of this._sessions.values()) {
            if (session.contractThreadId === contractThreadId) {
                return session;
            }
        }
        return null;
    }

    // ─── Private Helpers ─────────────────────────────────────────

    /**
     * Retrieves a session or throws a descriptive error.
     * Centralizes the null-check to keep public methods clean.
     */
    private _getSessionOrThrow(sessionId: string): SessionState {
        const session = this._sessions.get(sessionId);
        if (!session) {
            throw new Error(
                `[SessionTracker] Session not found: ${sessionId}. ` +
                `Was it created via createSession()?`
            );
        }
        return session;
    }

    /**
     * Persists a session state snapshot to disk as JSON.
     *
     * Why individual files instead of a single sessions.json:
     * - Avoids read-modify-write race conditions when multiple
     *   sessions are active simultaneously.
     * - Enables the Supervisor Daemon to watch individual files
     *   via filesystem events.
     */
    private async _persistSession(session: SessionState): Promise<void> {
        const filePath = path.join(
            this._sessionsDir,
            `${session.sessionId}.json`
        );

        try {
            const data = JSON.stringify(session, null, 2);
            await fs.promises.writeFile(filePath, data, 'utf8');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            console.error(
                `[SessionTracker] Failed to persist session ${session.sessionId}: ${message}`
            );
            // Re-throw so callers know persistence failed — silent data loss
            // is worse than a visible error in the orchestration loop.
            throw err;
        }
    }

    /**
     * Classifies an error detail string into a category label.
     * This is a simple heuristic — future phases will integrate
     * LLM-based classification from the Intervention Persona.
     */
    private _classifyError(errorDetail?: string): string {
        if (!errorDetail) {
            return 'unknown_error';
        }

        const lower = errorDetail.toLowerCase();

        if (lower.includes('compile') || lower.includes('tsc') || lower.includes('syntax')) {
            return 'compile_error';
        }
        if (lower.includes('timeout') || lower.includes('timed out')) {
            return 'timeout';
        }
        if (lower.includes('permission') || lower.includes('eacces')) {
            return 'permission_error';
        }
        if (lower.includes('not found') || lower.includes('enoent')) {
            return 'not_found';
        }
        if (lower.includes('network') || lower.includes('econnrefused')) {
            return 'network_error';
        }

        return 'runtime_error';
    }
}
