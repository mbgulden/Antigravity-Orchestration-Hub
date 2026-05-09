import * as assert from 'assert';
import * as vscode from 'vscode';
import { SyncEngine } from '../engine/SyncEngine';

suite('SyncEngine Test Suite', () => {
    const mockContext = {
        globalState: {
            get: <T>(key: string, defaultValue?: T): T | undefined => defaultValue,
            update: (key: string, _value: unknown): Thenable<void> => Promise.resolve()
        }
    } as unknown as vscode.ExtensionContext;

    test('SyncEngine exports correctly', () => {
        const engine = new SyncEngine(mockContext);
        assert.ok(engine !== undefined, 'SyncEngine should instantiate without errors');
        assert.ok(typeof engine.runContinuousSync === 'function', 'runContinuousSync should be a function');
    });

    test('SyncEngine accepts custom policy overrides', () => {
        const engine = new SyncEngine(mockContext, {
            maxFileSizeBytes: 1024,
            maxTotalSyncBytes: 1024 * 1024,
        });
        assert.ok(engine !== undefined, 'SyncEngine should accept custom policy');
    });

    test('getLastSyncStats returns zero before first sync', () => {
        const engine = new SyncEngine(mockContext);
        const stats = engine.getLastSyncStats();
        assert.strictEqual(stats.fileCount, 0, 'File count should be 0 before sync');
        assert.strictEqual(stats.totalBytes, 0, 'Total bytes should be 0 before sync');
    });
});
