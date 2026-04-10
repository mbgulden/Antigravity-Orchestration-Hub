import * as assert from 'assert';
import { StallDetector } from '../engine/StallDetector';
import type { SessionState, SessionAction } from '../engine/SessionTypes';

suite('StallDetector Evaluation Suite', () => {

    test('StallDetector triggers on attemptCount thresholds', () => {
        const session: SessionState = {
            sessionId: 'test-1',
            contractThreadId: 'c-1',
            agentRole: 'CORE-LOGIC-PLANNER',
            status: 'active',
            actionLog: [],
            reducerState: {
                lastAction: 'fail',
                lastTarget: 'db.json',
                errorType: 'timeout',
                errorMessage: 'db locked',
                attemptCount: 3,        // Threshold hit
                stallTicks: 0,
                tokensBurned: 100
            },
            createdAt: Date.now(),
            updatedAt: Date.now(),
            resolvedAt: null
        };

        const result = StallDetector.evaluate(session);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes('Attempt count threshold reached'));
    });

    test('StallDetector triggers on zero-progress stall ticks', () => {
        const session: SessionState = {
            sessionId: 'test-2',
            contractThreadId: 'c-1',
            agentRole: 'CORE-LOGIC-PLANNER',
            status: 'active',
            actionLog: [],
            reducerState: {
                lastAction: 'read',
                lastTarget: 'file.js',
                errorType: null,
                errorMessage: null,
                attemptCount: 0,
                stallTicks: 3,         // Threshold hit
                tokensBurned: 500
            },
            createdAt: Date.now(),
            updatedAt: Date.now(),
            resolvedAt: null
        };

        const result = StallDetector.evaluate(session);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes('Zero progress'));
    });

    test('StallDetector detects Error Persistence spanning distinct targets', () => {
        const actionLog: SessionAction[] = [
            { tick: 1, timestamp: 1000, action: 'bash', target: 'ls -la', result: 'error', errorDetail: 'SyntaxError: Unexpected token' },
            { tick: 2, timestamp: 2000, action: 'bash', target: 'cat file.txt', result: 'error', errorDetail: 'SyntaxError: Unexpected token' },
            { tick: 3, timestamp: 3000, action: 'js', target: 'console.log()', result: 'error', errorDetail: 'SyntaxError: Unexpected token' }
        ];

        const session: SessionState = {
            sessionId: 'test-3',
            contractThreadId: 'c-1',
            agentRole: 'CORE-LOGIC-PLANNER',
            status: 'active',
            actionLog: actionLog,
            reducerState: {
                lastAction: 'js',
                lastTarget: 'console.log()',
                errorType: 'syntax',
                errorMessage: 'SyntaxError: Unexpected token',
                attemptCount: 1, // Doesn't trigger attemptCount because target shifted
                stallTicks: 1,
                tokensBurned: 200
            },
            createdAt: Date.now(),
            updatedAt: Date.now(),
            resolvedAt: null
        };

        const result = StallDetector.evaluate(session);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes('Error Persistence'));
    });

    test('StallDetector does NOT trigger on progressive healthy sessions', () => {
        const actionLog: SessionAction[] = [
            { tick: 1, timestamp: 1000, action: 'bash', target: 'ls -la', result: 'success' },
            { tick: 2, timestamp: 2000, action: 'bash', target: 'cat file.txt', result: 'success' },
            { tick: 3, timestamp: 3000, action: 'bash', target: 'echo fail', result: 'error', errorDetail: 'Command not found' },
            { tick: 4, timestamp: 4000, action: 'bash', target: 'echo retry', result: 'success' } // recovered!
        ];

        const session: SessionState = {
            sessionId: 'test-4',
            contractThreadId: 'c-1',
            agentRole: 'CORE-LOGIC-PLANNER',
            status: 'active',
            actionLog: actionLog,
            reducerState: {
                lastAction: 'bash',
                lastTarget: 'echo retry',
                errorType: null,
                errorMessage: null,
                attemptCount: 0,
                stallTicks: 0,
                tokensBurned: 1200
            },
            createdAt: Date.now(),
            updatedAt: Date.now(),
            resolvedAt: null
        };

        const result = StallDetector.evaluate(session);
        assert.strictEqual(result.isStalled, false);
    });

});
