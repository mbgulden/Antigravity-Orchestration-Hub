import * as assert from 'assert';
import * as path from 'path';

const Module = require('module');
const originalRequire = Module.prototype.require;

let mockFs: any;
let mockVscode: any;

Module.prototype.require = function(moduleName: string) {
    if (moduleName === 'vscode') {
        return mockVscode;
    }
    if (moduleName === 'fs') {
        return mockFs;
    }
    return originalRequire.apply(this, arguments);
};

// Setup mocks before importing
mockFs = {
    existsSync: (p: string) => true,
    mkdirSync: () => {},
    writeFileSync: () => {},
    promises: {
        readFile: async () => JSON.stringify([]),
        writeFile: async (p: string, content: string) => {}
    }
};

mockVscode = {
    EventEmitter: class EventEmitter {
        event = () => {};
        fire() {}
        dispose() {}
    },
    RelativePattern: class RelativePattern {
        constructor(base: string, pattern: string) {}
    },
    workspace: {
        workspaceFolders: [{ uri: { fsPath: '/test/workspace' } }],
        createFileSystemWatcher: () => ({
            onDidChange: () => {},
            onDidCreate: () => {},
            onDidDelete: () => {},
            dispose: () => {}
        })
    },
    window: {
        showWarningMessage: () => {}
    }
};

// Now import dynamically so mocks apply correctly
const { SwarmLockManager } = require('../engine/SwarmLockManager');

suite('SwarmLockManager - Core Synchronization & Path Normalization Edge Cases', () => {
    let lockManager: any;
    let writtenLocks: any[] = [];
    let warnings: string[] = [];

    setup(() => {
        writtenLocks = [];
        warnings = [];

        mockFs.promises.writeFile = async (p: string, content: string) => {
            writtenLocks = JSON.parse(content);
        };

        mockVscode.window.showWarningMessage = (msg: string) => {
            warnings.push(msg);
        };

        lockManager = new SwarmLockManager();
        // Force synchronous initialization of locks
        lockManager._cachedLocks = [];
    });

    teardown(() => {
        if (lockManager) {
            lockManager.dispose();
        }
    });

    test('acquireLock handles path normalization and prevents collisions', () => {
        const agent1 = 'agent-1';
        const agent2 = 'agent-2';

        const messyPath = 'src/../src/file.ts';
        const cleanPath = path.join('src', 'file.ts'); // "src/file.ts"

        // 1. Agent 1 acquires lock on messy path
        const success1 = lockManager.acquireLock(messyPath, agent1);
        assert.strictEqual(success1, true, 'Should successfully acquire lock on messy path');

        // 2. Verify state using clean path
        assert.strictEqual(lockManager.isLocked(cleanPath), true, 'Clean path should be considered locked');
        assert.strictEqual(lockManager.getLockOwner(cleanPath), agent1, 'Clean path should return agent-1 as owner');

        // 3. Agent 2 attempts to acquire lock on clean path
        const success2 = lockManager.acquireLock(cleanPath, agent2);
        assert.strictEqual(success2, false, 'Should fail to acquire lock on clean path by another agent');

        // Verify collision warning was emitted
        assert.strictEqual(warnings.length, 1, 'Should emit a warning message for collision');
        assert.ok(warnings[0].includes('Swarm Collision Prevented'), 'Warning should indicate collision prevention');
    });

    test('acquireLock allows same agent to re-acquire (update timestamp)', () => {
        const agent1 = 'agent-1';
        const filePath = 'src/file.ts';

        lockManager.acquireLock(filePath, agent1);

        // Wait a tiny bit conceptually (simulate time pass)
        const firstTimestamp = writtenLocks[0].timestamp;

        // Mock Date.now to ensure timestamp differs
        const originalDateNow = Date.now;
        Date.now = () => originalDateNow() + 1000;

        try {
            const success = lockManager.acquireLock(filePath, agent1);
            assert.strictEqual(success, true, 'Same agent should be able to re-acquire the lock');
            assert.strictEqual(writtenLocks.length, 1, 'Should not duplicate lock entries');
            assert.ok(writtenLocks[0].timestamp > firstTimestamp, 'Timestamp should be updated');
        } finally {
            Date.now = originalDateNow;
        }
    });

    test('releaseLock normalizes paths and successfully removes the lock', () => {
        const agent1 = 'agent-1';
        const filePath = 'src/file.ts';
        const messyPath = 'src/../src/file.ts';

        lockManager.acquireLock(filePath, agent1);
        assert.strictEqual(lockManager.isLocked(filePath), true, 'File should be locked');

        lockManager.releaseLock(messyPath, agent1);
        assert.strictEqual(lockManager.isLocked(filePath), false, 'File should be unlocked after release via messy path');
    });

    test('releaseAllLocksForAgent removes all locks for a specific agent', () => {
        const agent1 = 'agent-1';
        const agent2 = 'agent-2';

        lockManager.acquireLock('file1.ts', agent1);
        lockManager.acquireLock('file2.ts', agent1);
        lockManager.acquireLock('file3.ts', agent2);

        assert.strictEqual(writtenLocks.length, 3, 'Should have 3 locks initially');

        lockManager.releaseAllLocksForAgent(agent1);

        assert.strictEqual(writtenLocks.length, 1, 'Should have 1 lock left');
        assert.strictEqual(writtenLocks[0].agentId, agent2, 'Remaining lock should belong to agent-2');
    });
});

suiteTeardown(() => {
    Module.prototype.require = originalRequire;
});
