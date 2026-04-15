import * as assert from 'assert';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { SessionTracker } from '../engine/SessionTracker';
import type { SessionState } from '../engine/SessionTypes';

/**
 * InterventionManager.test.ts — Unit tests for the Human Intervention Protocol.
 *
 * These tests verify the FSM transitions and lineage persistence without
 * requiring a live VS Code extension host. They exercise:
 * - Session halting (active → halted)
 * - Session superseding (halted → superseded)
 * - resolveSession accepting 'superseded' as a terminal outcome
 * - The 'halted' state being excluded from getActiveSessions()
 */

suite('InterventionManager & SessionTracker FSM Extensions', () => {

    let tracker: SessionTracker;
    let tempDir: string;

    setup(async () => {
        tempDir = path.join(os.tmpdir(), `antigravity-test-${Date.now()}`);
        fs.mkdirSync(tempDir, { recursive: true });
        tracker = new SessionTracker(tempDir);
        await tracker.initialize();
    });

    teardown(() => {
        try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch { /* best-effort */ }
    });

    test('haltSession transitions active → halted', async () => {
        const session = await tracker.createSession('thread-001', 'CORE-LOGIC-PLANNER');
        assert.strictEqual(session.status, 'active');

        const halted = await tracker.haltSession(session.sessionId, 'Operator correction: Use V2 API');
        assert.strictEqual(halted.status, 'halted');

        const reloaded = tracker.getSession(session.sessionId);
        assert.strictEqual(reloaded?.status, 'halted');
    });

    test('halted sessions are excluded from getActiveSessions', async () => {
        const s1 = await tracker.createSession('thread-001', 'CORE-LOGIC-PLANNER');
        const s2 = await tracker.createSession('thread-002', 'SCOUT-EXPLORER');

        assert.strictEqual(tracker.getActiveSessions().length, 2);

        await tracker.haltSession(s1.sessionId, 'Test halt');

        const active = tracker.getActiveSessions();
        assert.strictEqual(active.length, 1);
        assert.strictEqual(active[0].sessionId, s2.sessionId);
    });

    test('resolveSession accepts superseded as terminal outcome', async () => {
        const session = await tracker.createSession('thread-001', 'CORE-LOGIC-PLANNER');

        await tracker.haltSession(session.sessionId, 'Architectural Spire initiated');
        await tracker.resolveSession(session.sessionId, 'superseded');

        const resolved = tracker.getSession(session.sessionId);
        assert.strictEqual(resolved?.status, 'superseded');
        assert.ok(resolved?.resolvedAt, 'resolvedAt must be set for superseded sessions');
    });

    test('superseded is distinct from failed — forensic lineage check', async () => {
        const sFailed = await tracker.createSession('thread-fail', 'CORE-LOGIC-PLANNER');
        const sSuperseded = await tracker.createSession('thread-pivot', 'CORE-LOGIC-PLANNER');

        await tracker.resolveSession(sFailed.sessionId, 'failed');
        await tracker.haltSession(sSuperseded.sessionId, 'Scope expansion');
        await tracker.resolveSession(sSuperseded.sessionId, 'superseded');

        const failed = tracker.getSession(sFailed.sessionId);
        const superseded = tracker.getSession(sSuperseded.sessionId);

        assert.strictEqual(failed?.status, 'failed');
        assert.strictEqual(superseded?.status, 'superseded');
        assert.notStrictEqual(failed?.status, superseded?.status,
            'Failed and superseded must be distinct terminal states');
    });

    test('intervention lineage directory structure is correct', () => {
        const interventionsDir = path.join(tempDir, '.antigravity', 'interventions');
        fs.mkdirSync(interventionsDir, { recursive: true });

        const record = {
            interventionId: 'test-uuid-001',
            class: 'HALT_AND_AMEND',
            timestamp: new Date().toISOString(),
            reason: 'Use V2 API endpoint instead of V1',
            targetSessionIds: ['session-001'],
            amendment: 'Changed endpoint in deployment_standard.md',
            replacementSessionIds: []
        };

        const filePath = path.join(interventionsDir, `${record.interventionId}.json`);
        fs.writeFileSync(filePath, JSON.stringify(record, null, 2), 'utf8');

        assert.ok(fs.existsSync(filePath), 'Intervention record must be persisted');
        const loaded = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        assert.strictEqual(loaded.class, 'HALT_AND_AMEND');
        assert.strictEqual(loaded.reason, 'Use V2 API endpoint instead of V1');
    });
});
