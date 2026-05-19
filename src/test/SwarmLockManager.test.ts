import * as assert from 'assert';
import * as path from 'path';

// Mocking vscode BEFORE importing SwarmLockManager
import * as Module from 'module';

const originalRequire = (Module as any).prototype.require;

let mockFsContent: Record<string, string> = {};
let mockFsWatchers: any[] = [];
let mockVscodeWarningMessages: string[] = [];

suite('SwarmLockManager Edge Case Tests', () => {

    setup(() => {
        mockFsContent = {};
        mockFsWatchers = [];
        mockVscodeWarningMessages = [];

        (Module as any).prototype.require = function (request: string) {
            if (request === 'vscode') {
                return {
                    workspace: {
                        workspaceFolders: [{ uri: { fsPath: '/mock/workspace/root' } }],
                        createFileSystemWatcher: () => {
                            const watcher = {
                                onDidChange: () => {},
                                onDidCreate: () => {},
                                onDidDelete: () => {},
                                dispose: () => {}
                            };
                            mockFsWatchers.push(watcher);
                            return watcher;
                        }
                    },
                    window: {
                        showWarningMessage: (msg: string) => {
                            mockVscodeWarningMessages.push(msg);
                        }
                    },
                    EventEmitter: class EventEmitter {
                        private listeners: any[] = [];
                        event = (listener: any) => {
                            this.listeners.push(listener);
                        };
                        fire = () => {
                            for (const listener of this.listeners) {
                                listener();
                            }
                        };
                        dispose = () => {};
                    },
                    RelativePattern: class RelativePattern {
                        constructor(public base: string, public pattern: string) {}
                    }
                };
            }
            if (request === 'fs') {
                const actualFs = originalRequire.apply(this, arguments);
                return {
                    ...actualFs,
                    existsSync: (p: string) => {
                        if (typeof p === 'string') {
                            if (p === '/mock/workspace/root/.antigravity' || p === '/mock/workspace/root') return true;
                            if (p.includes('.antigravity/swarm_locks.json')) return true;
                        }
                        return actualFs.existsSync(p);
                    },
                    mkdirSync: (p: string, opts: any) => {
                        if (typeof p === 'string' && p.includes('.antigravity')) return;
                        return actualFs.mkdirSync(p, opts);
                    },
                    writeFileSync: (p: string, content: string, opts: any) => {
                        if (typeof p === 'string' && p.includes('.antigravity')) {
                            mockFsContent[p] = content;
                            return;
                        }
                        return actualFs.writeFileSync(p, content, opts);
                    },
                    promises: {
                        ...actualFs.promises,
                        readFile: async (p: string, opts: any) => {
                            if (typeof p === 'string' && p.includes('.antigravity')) {
                                if (p in mockFsContent) {
                                    return mockFsContent[p];
                                }
                                return '[]';
                            }
                            return actualFs.promises.readFile(p, opts);
                        },
                        writeFile: async (p: string, content: string, opts: any) => {
                            if (typeof p === 'string' && p.includes('.antigravity')) {
                                mockFsContent[p] = content;
                                return;
                            }
                            return actualFs.promises.writeFile(p, content, opts);
                        }
                    }
                };
            }
            return originalRequire.apply(this, arguments);
        };
    });

    teardown(() => {
        // Restore original require to prevent pollution
        (Module as any).prototype.require = originalRequire;

        // Remove SwarmLockManager from cache so it picks up the real/mocked dependencies next time if needed
        const lockManagerPath = require.resolve('../engine/SwarmLockManager');
        if (require.cache[lockManagerPath]) {
            delete require.cache[lockManagerPath];
        }
    });

    test('SwarmLockManager prevents lock collision and normalizes paths across varying representations', async () => {
        const { SwarmLockManager } = require('../engine/SwarmLockManager');

        const manager = new SwarmLockManager();
        await new Promise(resolve => setTimeout(resolve, 10)); // wait for async reloadLocks

        // 1. Acquire lock for agentA using a relative path
        const success1 = manager.acquireLock('./some/path/file.txt', 'agentA');
        assert.strictEqual(success1, true, 'Should acquire lock for agentA');

        // Wait for async write to complete
        await new Promise(resolve => setTimeout(resolve, 10));

        // 2. Check path normalization edge case: try to check if locked with a different path format
        const locked = manager.isLocked('some/path/file.txt');
        assert.strictEqual(locked, true, 'isLocked should use normalized paths and detect the lock');

        // 3. Collision test: AgentB tries to acquire the same lock using yet another path format
        const success2 = manager.acquireLock('some/path/file.txt', 'agentB');
        assert.strictEqual(success2, false, 'Should prevent agentB from acquiring the lock due to normalization collision');
        assert.strictEqual(mockVscodeWarningMessages.length, 1, 'Should show warning message for collision');
        assert.ok(mockVscodeWarningMessages[0].includes('agentA'), 'Warning message should mention agentA');

        // 4. Update test: AgentA acquires it again to update timestamp
        const success3 = manager.acquireLock('some/path/file.txt', 'agentA');
        assert.strictEqual(success3, true, 'Should allow agentA to update its own lock using normalized path');

        // Wait for async write to complete
        await new Promise(resolve => setTimeout(resolve, 10));

        // 5. Release lock using normalized path
        manager.releaseLock('some/path/file.txt', 'agentA');

        await new Promise(resolve => setTimeout(resolve, 10));

        const lockedAfterRelease = manager.isLocked('./some/path/file.txt');
        assert.strictEqual(lockedAfterRelease, false, 'Lock should be released correctly using normalized path');

        manager.dispose();
    });
});