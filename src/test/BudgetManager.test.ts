import * as assert from 'assert';
import { BudgetManager, UsageTelemetry } from '../engine/BudgetManager';
import { StateManager } from '../state/StateManager';

// Manually declare mocha globals since @types/mocha is missing in the environment
declare var suite: (name: string, fn: () => void) => void;
declare var test: (name: string, fn: () => void) => void;
declare var setup: (fn: () => void) => void;

suite('BudgetManager Test Suite', () => {
    let mockTelemetryUpdates: UsageTelemetry[][] = [];

    const mockStateManager = {
        updateTelemetry: (telemetry: UsageTelemetry[]) => {
            mockTelemetryUpdates.push(telemetry);
        }
    } as unknown as StateManager;

    // Helper to reset the singleton for testing
    const resetBudgetManager = () => {
        (BudgetManager as any)._instance = undefined;
        mockTelemetryUpdates = [];
    };

    setup(() => {
        resetBudgetManager();
    });

    test('BudgetManager.getInstance returns singleton', () => {
        const instance1 = BudgetManager.getInstance(mockStateManager);
        const instance2 = BudgetManager.getInstance(mockStateManager);
        assert.strictEqual(instance1, instance2, 'Should return the same instance');
    });

    test('initializeThread adds telemetry and broadcasts update', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('thread-1', 'coder', 'Headless API', 1000, 5000);

        const telemetry = manager.getTelemetry('thread-1');
        assert.ok(telemetry, 'Telemetry should exist');
        assert.strictEqual(telemetry?.threadId, 'thread-1');
        assert.strictEqual(telemetry?.budgetLimit, 1000);

        assert.strictEqual(mockTelemetryUpdates.length, 1, 'Should broadcast update');
        assert.strictEqual(mockTelemetryUpdates[0][0].threadId, 'thread-1');
    });

    test('recordCloudUsage updates tokens for Headless API', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('thread-1', 'coder', 'Headless API', 1000, 5000);

        manager.recordCloudUsage('thread-1', 100, 50);
        const telemetry = manager.getTelemetry('thread-1');
        assert.strictEqual(telemetry?.cloudTokensUsed, 150);

        // recordCloudUsage should NOT update if targetHead is NOT Headless API
        manager.initializeThread('thread-2', 'coder', 'Local AI', 1000, 5000);
        manager.recordCloudUsage('thread-2', 100, 50);
        assert.strictEqual(manager.getTelemetry('thread-2')?.cloudTokensUsed, 0);
    });

    test('recordLocalContextAddition updates tokens for Local AI', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('thread-local', 'coder', 'Local AI', null, 5000);

        manager.recordLocalContextAddition('thread-local', 500);
        const telemetry = manager.getTelemetry('thread-local');
        assert.strictEqual(telemetry?.localContextFilled, 500);

        // Should NOT update if NOT Local AI
        manager.initializeThread('thread-cloud', 'coder', 'Headless API', 1000, 5000);
        manager.recordLocalContextAddition('thread-cloud', 500);
        assert.strictEqual(manager.getTelemetry('thread-cloud')?.localContextFilled, 0);
    });

    test('resetLocalContext resets tokens for Local AI', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('thread-local', 'coder', 'Local AI', null, 5000);
        manager.recordLocalContextAddition('thread-local', 1000);

        manager.resetLocalContext('thread-local', 100);
        assert.strictEqual(manager.getTelemetry('thread-local')?.localContextFilled, 100);
    });

    test('checkCloudOverage correctly identifies overage', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('thread-1', 'coder', 'Headless API', 100, 5000);

        assert.strictEqual(manager.checkCloudOverage('thread-1'), false);
        manager.recordCloudUsage('thread-1', 60, 40);
        assert.strictEqual(manager.checkCloudOverage('thread-1'), true);

        // Should return false if budgetLimit is null
        manager.initializeThread('thread-2', 'coder', 'Headless API', null, 5000);
        manager.recordCloudUsage('thread-2', 1000, 1000);
        assert.strictEqual(manager.checkCloudOverage('thread-2'), false);
    });

    test('isLocalContextCritical correctly identifies 80% threshold', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('thread-local', 'coder', 'Local AI', null, 1000);

        manager.recordLocalContextAddition('thread-local', 799);
        assert.strictEqual(manager.isLocalContextCritical('thread-local'), false);

        manager.recordLocalContextAddition('thread-local', 1);
        assert.strictEqual(manager.isLocalContextCritical('thread-local'), true);
    });

    test('clearAll removes all telemetry', () => {
        const manager = BudgetManager.getInstance(mockStateManager);
        manager.initializeThread('t1', 'c', 'Local AI', null, 1000);
        manager.initializeThread('t2', 'c', 'Headless API', 100, 1000);

        assert.strictEqual(manager.getAllTelemetry().length, 2);
        manager.clearAll();
        assert.strictEqual(manager.getAllTelemetry().length, 0);
    });
});
