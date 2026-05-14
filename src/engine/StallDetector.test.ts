import * as assert from 'assert';
import { StallDetector } from './StallDetector';
import { SessionState, SessionAction } from './SessionTypes';

describe('StallDetector Test Suite', () => {
    let mockState: SessionState;

    beforeEach(() => {
        mockState = {
            sessionId: '123',
            contractThreadId: '456',
            agentRole: 'CORE-LOGIC-PLANNER',
            status: 'active',
            actionLog: [],
            reducerState: {
                lastAction: 'test',
                lastTarget: 'test',
                errorType: null,
                errorMessage: null,
                attemptCount: 0,
                stallTicks: 0,
                tokensBurned: 0
            },
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null
        };
    });

    it('should detect stall based on attempt count', () => {
        mockState.reducerState.attemptCount = 3;
        mockState.actionLog = [
            { tick: 1, timestamp: 0, action: 'test', target: 'test', result: 'error', errorDetail: 'err' },
            { tick: 2, timestamp: 0, action: 'test', target: 'test', result: 'error', errorDetail: 'err' },
            { tick: 3, timestamp: 0, action: 'test', target: 'test', result: 'error', errorDetail: 'err' }
        ];

        const result = StallDetector.evaluate(mockState);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes('Attempt count threshold reached'));
    });

    it('should detect stall based on stall ticks', () => {
        mockState.reducerState.stallTicks = 3;
        const result = StallDetector.evaluate(mockState);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes('Zero progress over 3 consecutive ticks'));
    });

    it('should detect stall based on error persistence', () => {
        mockState.actionLog = [
            { tick: 1, timestamp: 0, action: 'test1', target: 'target1', result: 'error', errorDetail: 'SAME_ERROR' },
            { tick: 2, timestamp: 0, action: 'test2', target: 'target2', result: 'error', errorDetail: 'SAME_ERROR' },
            { tick: 3, timestamp: 0, action: 'test3', target: 'target3', result: 'error', errorDetail: 'SAME_ERROR' }
        ];

        const result = StallDetector.evaluate(mockState);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes('Error Persistence'));
    });

    it('should not detect stall when error persistence is broken by success', () => {
        mockState.actionLog = [
            { tick: 1, timestamp: 0, action: 'test1', target: 'target1', result: 'error', errorDetail: 'SAME_ERROR' },
            { tick: 2, timestamp: 0, action: 'test2', target: 'target2', result: 'success' },
            { tick: 3, timestamp: 0, action: 'test3', target: 'target3', result: 'error', errorDetail: 'SAME_ERROR' },
            { tick: 4, timestamp: 0, action: 'test4', target: 'target4', result: 'error', errorDetail: 'SAME_ERROR' }
        ];

        const result = StallDetector.evaluate(mockState);
        assert.strictEqual(result.isStalled, false);
    });

    it('should not detect stall for healthy state', () => {
        mockState.actionLog = [
            { tick: 1, timestamp: 0, action: 'test1', target: 'target1', result: 'success' }
        ];
        const result = StallDetector.evaluate(mockState);
        assert.strictEqual(result.isStalled, false);
    });
});
