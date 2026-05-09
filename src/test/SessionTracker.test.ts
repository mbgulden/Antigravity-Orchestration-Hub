import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { SessionTracker } from '../engine/SessionTracker';
import type { SessionAction } from '../engine/SessionTypes';

/**
 * SessionTracker Unit Tests
 *
 * Tests the deterministic session state machine in isolation using a
 * temporary directory for disk persistence. No vscode APIs required.
 *
 * Coverage:
 * 1. Session creation — UUID generation, base state, disk persistence
 * 2. Action recording — reducer derivation, error classification
 * 3. Repeated error tracking — attemptCount increments correctly
 * 4. Stall detection — stallTicks FSM transition at threshold
 * 5. Intervention triggering — status freeze, defensive copy
 * 6. Session resolution — terminal state + resolvedAt timestamp
 */
suite('SessionTracker Test Suite', () => {
    let tracker: SessionTracker;
    let tempDir: string;

    /**
     * Creates a fresh temp directory and tracker for each test to
     * prevent cross-test state contamination.
     */
    setup(async () => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-test-'));
        tracker = new SessionTracker(tempDir);
        await tracker.initialize();
    });

    /**
     * Cleans up the temp directory after each test to avoid
     * accumulating orphaned test artifacts.
     */
    teardown(() => {
        try {
            fs.rmSync(tempDir, { recursive: true, force: true });
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            console.error(`[Test Teardown] Failed to clean temp dir: ${message}`);
        }
    });

    // ─── Session Creation ────────────────────────────────────────

    test('createSession generates a valid session with UUID and base state', async () => {
        const session = await tracker.createSession('thread-001', 'CORE-LOGIC-PLANNER');

        // UUID v4 format: 8-4-4-4-12 hex characters
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        assert.ok(uuidRegex.test(session.sessionId), 'sessionId should be a valid UUID v4');

        assert.strictEqual(session.contractThreadId, 'thread-001');
        assert.strictEqual(session.agentRole, 'CORE-LOGIC-PLANNER');
        assert.strictEqual(session.status, 'active');
        assert.strictEqual(session.actionLog.length, 0);
        assert.strictEqual(session.resolvedAt, null);

        // Reducer should be in pristine state
        assert.strictEqual(session.reducerState.lastAction, '');
        assert.strictEqual(session.reducerState.attemptCount, 0);
        assert.strictEqual(session.reducerState.stallTicks, 0);
        assert.strictEqual(session.reducerState.tokensBurned, 0);
        assert.strictEqual(session.reducerState.errorType, null);
    });

    test('createSession persists session JSON to disk', async () => {
        const session = await tracker.createSession('thread-002', 'SEC-OPS-AUDITOR');
        const filePath = path.join(tempDir, '.agents', 'sessions', `${session.sessionId}.json`);

        assert.ok(fs.existsSync(filePath), 'Session JSON file should exist on disk');

        const diskData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        assert.strictEqual(diskData.sessionId, session.sessionId);
        assert.strictEqual(diskData.agentRole, 'SEC-OPS-AUDITOR');
    });

    test('getSession returns session after creation', async () => {
        const created = await tracker.createSession('thread-003', 'CORE-LOGIC-PLANNER');
        const fetched = tracker.getSession(created.sessionId);

        assert.ok(fetched !== null, 'getSession should return the created session');
        assert.strictEqual(fetched!.sessionId, created.sessionId);
    });

    test('getSession returns null for unknown session ID', () => {
        const result = tracker.getSession('nonexistent-id');
        assert.strictEqual(result, null, 'Should return null for unknown session');
    });

    // ─── Action Recording ────────────────────────────────────────

    test('recordAction appends to actionLog and updates reducer', async () => {
        const session = await tracker.createSession('thread-010', 'CORE-LOGIC-PLANNER');

        const action: SessionAction = {
            tick: 1,
            timestamp: Date.now(),
            action: 'file_edit',
            target: 'src/index.ts',
            result: 'success',
        };

        await tracker.recordAction(session.sessionId, action, 500);

        const updated = tracker.getSession(session.sessionId)!;
        assert.strictEqual(updated.actionLog.length, 1);
        assert.strictEqual(updated.reducerState.lastAction, 'file_edit');
        assert.strictEqual(updated.reducerState.lastTarget, 'src/index.ts');
        assert.strictEqual(updated.reducerState.errorType, null);
        assert.strictEqual(updated.reducerState.attemptCount, 0);
        assert.strictEqual(updated.reducerState.tokensBurned, 500);
    });

    test('recordAction classifies error types from errorDetail', async () => {
        const session = await tracker.createSession('thread-011', 'CORE-LOGIC-PLANNER');

        const errorAction: SessionAction = {
            tick: 1,
            timestamp: Date.now(),
            action: 'compile',
            target: 'src/main.ts',
            result: 'error',
            errorDetail: 'tsc: Cannot find module "./missing"',
        };

        await tracker.recordAction(session.sessionId, errorAction, 100);

        const updated = tracker.getSession(session.sessionId)!;
        assert.strictEqual(updated.reducerState.errorType, 'compile_error');
        assert.strictEqual(updated.reducerState.attemptCount, 1);
    });

    // ─── Repeated Error Tracking ─────────────────────────────────

    test('recordAction increments attemptCount on repeated same-target errors', async () => {
        const session = await tracker.createSession('thread-020', 'CORE-LOGIC-PLANNER');

        const makeError = (tick: number): SessionAction => ({
            tick,
            timestamp: Date.now(),
            action: 'compile',
            target: 'src/broken.ts',
            result: 'error',
            errorDetail: 'Syntax error on line 42',
        });

        // First error: attemptCount should be 1
        await tracker.recordAction(session.sessionId, makeError(1), 100);
        let state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.attemptCount, 1, 'First error: attemptCount = 1');

        // Second identical error: attemptCount should be 2
        await tracker.recordAction(session.sessionId, makeError(2), 200);
        state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.attemptCount, 2, 'Second error: attemptCount = 2');

        // Third identical error: attemptCount should be 3
        await tracker.recordAction(session.sessionId, makeError(3), 300);
        state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.attemptCount, 3, 'Third error: attemptCount = 3');
    });

    test('attemptCount resets when error target changes', async () => {
        const session = await tracker.createSession('thread-021', 'CORE-LOGIC-PLANNER');

        // Error on target A
        await tracker.recordAction(session.sessionId, {
            tick: 1, timestamp: Date.now(),
            action: 'compile', target: 'src/a.ts',
            result: 'error', errorDetail: 'Error in A',
        }, 100);

        let state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.attemptCount, 1);

        // Error on target B — different target, count resets to 1
        await tracker.recordAction(session.sessionId, {
            tick: 2, timestamp: Date.now(),
            action: 'compile', target: 'src/b.ts',
            result: 'error', errorDetail: 'Error in B',
        }, 200);

        state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.attemptCount, 1, 'Should reset to 1 on new target');
    });

    test('attemptCount resets to 0 on success', async () => {
        const session = await tracker.createSession('thread-022', 'CORE-LOGIC-PLANNER');

        // Record an error
        await tracker.recordAction(session.sessionId, {
            tick: 1, timestamp: Date.now(),
            action: 'compile', target: 'src/x.ts',
            result: 'error', errorDetail: 'Compile failed',
        }, 100);

        // Then a success
        await tracker.recordAction(session.sessionId, {
            tick: 2, timestamp: Date.now(),
            action: 'compile', target: 'src/x.ts',
            result: 'success',
        }, 200);

        const state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.attemptCount, 0, 'Success should reset attemptCount');
        assert.strictEqual(state.reducerState.errorType, null);
    });

    // ─── Stall Detection ─────────────────────────────────────────

    test('markStalled increments stallTicks and transitions at threshold', async () => {
        const session = await tracker.createSession('thread-030', 'CORE-LOGIC-PLANNER');

        // First stall tick — status should remain active
        await tracker.markStalled(session.sessionId);
        let state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.stallTicks, 1);
        assert.strictEqual(state.status, 'active', 'One stall tick: still active');

        // Second stall tick — status should transition to stalled
        await tracker.markStalled(session.sessionId);
        state = tracker.getSession(session.sessionId)!;
        assert.strictEqual(state.reducerState.stallTicks, 2);
        assert.strictEqual(state.status, 'stalled', 'Two stall ticks: now stalled');
    });

    // ─── Intervention ────────────────────────────────────────────

    test('triggerIntervention freezes session and returns diagnostic copy', async () => {
        const session = await tracker.createSession('thread-040', 'CORE-LOGIC-PLANNER');

        // Record some state first
        await tracker.recordAction(session.sessionId, {
            tick: 1, timestamp: Date.now(),
            action: 'deploy', target: 'production',
            result: 'error', errorDetail: 'Permission denied (EACCES)',
        }, 5000);

        const frozen = await tracker.triggerIntervention(session.sessionId);

        assert.strictEqual(frozen.status, 'intervention');
        assert.strictEqual(frozen.reducerState.errorType, 'permission_error');
        assert.strictEqual(frozen.reducerState.tokensBurned, 5000);

        // Verify the return is a copy, not the same reference
        const original = tracker.getSession(session.sessionId)!;
        assert.notStrictEqual(
            frozen.reducerState,
            original.reducerState,
            'Should return a defensive copy of reducerState'
        );
    });

    // ─── Resolution ──────────────────────────────────────────────

    test('resolveSession sets terminal status and resolvedAt timestamp', async () => {
        const session = await tracker.createSession('thread-050', 'CORE-LOGIC-PLANNER');

        await tracker.resolveSession(session.sessionId, 'completed');

        const resolved = tracker.getSession(session.sessionId)!;
        assert.strictEqual(resolved.status, 'completed');
        assert.ok(resolved.resolvedAt !== null, 'resolvedAt should be set');
        assert.ok(resolved.resolvedAt! >= resolved.createdAt, 'resolvedAt >= createdAt');
    });

    test('resolveSession with failed outcome', async () => {
        const session = await tracker.createSession('thread-051', 'CORE-LOGIC-PLANNER');

        await tracker.resolveSession(session.sessionId, 'failed');

        const resolved = tracker.getSession(session.sessionId)!;
        assert.strictEqual(resolved.status, 'failed');
        assert.ok(resolved.resolvedAt !== null);
    });

    // ─── Error Handling ──────────────────────────────────────────

    test('recordAction throws for nonexistent session', async () => {
        const action: SessionAction = {
            tick: 1, timestamp: Date.now(),
            action: 'test', target: 'test',
            result: 'success',
        };

        await assert.rejects(
            () => tracker.recordAction('fake-id', action, 0),
            /Session not found/,
            'Should throw for unknown sessionId'
        );
    });
});
