import * as assert from 'assert';
import { StallDetector } from './StallDetector';
import type { SessionState } from './SessionTypes';
import type { PersonaId } from './PersonaTypes';

suite('StallDetector Test Suite', () => {
    test('should return isStalled: false for healthy state', () => {
        const sessionState: SessionState = {
            sessionId: 'test-123',
            contractThreadId: 'thread-123',
            agentRole: 'TEST-ENGINEER' as PersonaId,
            status: 'active',
            actionLog: [
                { tick: 1, timestamp: 100, action: 'cmd', target: 'a', result: 'success' }
            ],
            reducerState: {
                lastAction: 'cmd',
                lastTarget: 'a',
                errorType: null,
                errorMessage: null,
                attemptCount: 0,
                stallTicks: 0,
                tokensBurned: 100
            },
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null
        };

        const result = StallDetector.evaluate(sessionState);
        assert.strictEqual(result.isStalled, false);
    });

    test('should detect stall due to attemptCount threshold reached', () => {
        const sessionState: SessionState = {
            sessionId: 'test-123',
            contractThreadId: 'thread-123',
            agentRole: 'TEST-ENGINEER' as PersonaId,
            status: 'active',
            actionLog: [
                { tick: 1, timestamp: 100, action: 'cmd', target: 'a', result: 'error', errorDetail: 'err' },
                { tick: 2, timestamp: 200, action: 'cmd', target: 'a', result: 'error', errorDetail: 'err' },
                { tick: 3, timestamp: 300, action: 'cmd', target: 'a', result: 'error', errorDetail: 'err' },
            ],
            reducerState: {
                lastAction: 'cmd',
                lastTarget: 'a',
                errorType: 'err',
                errorMessage: 'err',
                attemptCount: 3,
                stallTicks: 0,
                tokensBurned: 100
            },
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null
        };

        const result = StallDetector.evaluate(sessionState);
        assert.strictEqual(result.isStalled, true);
        assert.strictEqual(result.reason?.includes('Attempt count threshold reached'), true);
        assert.strictEqual(result.stalledTurns.length, 3);
    });

    test('should detect stall due to stallTicks threshold reached', () => {
        const sessionState: SessionState = {
            sessionId: 'test-123',
            contractThreadId: 'thread-123',
            agentRole: 'TEST-ENGINEER' as PersonaId,
            status: 'active',
            actionLog: [
                { tick: 1, timestamp: 100, action: 'think', target: 'a', result: 'success' },
                { tick: 2, timestamp: 200, action: 'think', target: 'a', result: 'success' },
                { tick: 3, timestamp: 300, action: 'think', target: 'a', result: 'success' },
                { tick: 4, timestamp: 400, action: 'think', target: 'a', result: 'success' },
            ],
            reducerState: {
                lastAction: 'think',
                lastTarget: 'a',
                errorType: null,
                errorMessage: null,
                attemptCount: 0,
                stallTicks: 3,
                tokensBurned: 100
            },
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null
        };

        const result = StallDetector.evaluate(sessionState);
        assert.strictEqual(result.isStalled, true);
        assert.strictEqual(result.reason?.includes('Zero progress over 3 consecutive ticks'), true);
        assert.strictEqual(result.stalledTurns.length, 4);
    });

    test('should detect stall due to Error Persistence across distinct targets', () => {
        const sessionState: SessionState = {
            sessionId: 'test-123',
            contractThreadId: 'thread-123',
            agentRole: 'TEST-ENGINEER' as PersonaId,
            status: 'active',
            actionLog: [
                { tick: 1, timestamp: 100, action: 'cmd', target: 'a', result: 'error', errorDetail: 'ENOENT' },
                { tick: 2, timestamp: 200, action: 'cmd', target: 'b', result: 'error', errorDetail: 'ENOENT' },
                { tick: 3, timestamp: 300, action: 'cmd', target: 'c', result: 'error', errorDetail: 'ENOENT' },
            ],
            reducerState: {
                lastAction: 'cmd',
                lastTarget: 'c',
                errorType: 'ENOENT',
                errorMessage: 'ENOENT',
                attemptCount: 1,
                stallTicks: 0,
                tokensBurned: 100
            },
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null
        };

        const result = StallDetector.evaluate(sessionState);
        assert.strictEqual(result.isStalled, true);
        assert.strictEqual(result.reason?.includes('The exact same failure signature occurred across multiple iterations.'), true);
        assert.strictEqual(result.stalledTurns.length, 3);
    });

    test('should wipe consecutive error tracking on success', () => {
        const sessionState: SessionState = {
            sessionId: 'test-123',
            contractThreadId: 'thread-123',
            agentRole: 'TEST-ENGINEER' as PersonaId,
            status: 'active',
            actionLog: [
                { tick: 1, timestamp: 100, action: 'cmd', target: 'a', result: 'error', errorDetail: 'ENOENT' },
                { tick: 2, timestamp: 200, action: 'cmd', target: 'b', result: 'error', errorDetail: 'ENOENT' },
                { tick: 3, timestamp: 300, action: 'cmd', target: 'a', result: 'success' },
                { tick: 4, timestamp: 400, action: 'cmd', target: 'c', result: 'error', errorDetail: 'ENOENT' },
            ],
            reducerState: {
                lastAction: 'cmd',
                lastTarget: 'c',
                errorType: 'ENOENT',
                errorMessage: 'ENOENT',
                attemptCount: 1,
                stallTicks: 0,
                tokensBurned: 100
            },
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null
        };

        const result = StallDetector.evaluate(sessionState);
        assert.strictEqual(result.isStalled, false);
    });
});
