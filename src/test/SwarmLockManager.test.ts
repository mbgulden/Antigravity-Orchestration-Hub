import * as assert from 'assert';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

suite('SwarmLockManager Error Handling suite', () => {

    let tempDir: string;
    let lockManager: any; // Type as any for testing internal methods
    let lockFilePath: string;
    let originalReadFile: any;
    let originalWriteFile: any;

    setup(async () => {
        tempDir = path.join(os.tmpdir(), `swarm-lock-test-${Date.now()}`);
        fs.mkdirSync(tempDir, { recursive: true });
        lockFilePath = path.join(tempDir, '.antigravity', 'swarm_locks.json');

        // Before instantiating SwarmLockManager, we can intercept fs functions globally since they are imported with 'import * as fs' which resolves to the global fs object.
        originalReadFile = fs.promises.readFile;
        originalWriteFile = fs.promises.writeFile;

        const Module = require('module');
        const originalRequire = Module.prototype.require;

        let mockedVsCode = {
            workspace: {
                workspaceFolders: [{ uri: { fsPath: tempDir } }],
                createFileSystemWatcher: () => ({
                    onDidChange: () => {},
                    onDidCreate: () => {},
                    onDidDelete: () => {},
                    dispose: () => {}
                })
            },
            EventEmitter: class {
                public event = () => {};
                fire() {}
                dispose() {}
            },
            RelativePattern: class {
                constructor(public base: string, public pattern: string) {}
            },
            window: {
                showWarningMessage: () => {}
            }
        };

        Module.prototype.require = function(request: string) {
            if (request === 'vscode') {
                return mockedVsCode;
            }
            return originalRequire.apply(this, arguments);
        };

        const { SwarmLockManager } = require('../engine/SwarmLockManager');
        lockManager = new SwarmLockManager();

        // Restore require to not break mocha
        Module.prototype.require = originalRequire;

        // Ensure initial async load is complete by waiting a tick
        await new Promise(resolve => setTimeout(resolve, 50));
    });

    teardown(() => {
        if (lockManager) lockManager.dispose();
        try {
            fs.rmSync(tempDir, { recursive: true, force: true });
        } catch (e) {
            // Ignore
        }

        fs.promises.readFile = originalReadFile;
        fs.promises.writeFile = originalWriteFile;
    });

    test('reloads locks gracefully when fs.promises.readFile fails', async () => {
        let errorLogged = false;
        const originalConsoleError = console.error;
        console.error = (msg: string, err: any) => {
            if (msg && msg.includes && msg.includes('Error reading lock file asynchronously')) {
                errorLogged = true;
            }
        };

        fs.promises.readFile = async () => {
            throw new Error('Simulated read error');
        };

        try {
            // Call private method
            lockManager._reloadLocksAsync();
            // Wait for promise to resolve/reject internally
            await new Promise(resolve => setTimeout(resolve, 50));
        } finally {
            console.error = originalConsoleError;
        }

        assert.strictEqual(errorLogged, true, "Should have caught and logged the read error");
    });

    test('writes locks gracefully when fs.promises.writeFile fails', async () => {
        let errorLogged = false;
        const originalConsoleError = console.error;
        console.error = (msg: string, err: any) => {
            if (msg && msg.includes && (msg.includes('Error writing lock file asynchronously') || msg.includes('Error writing lock file'))) {
                errorLogged = true;
            }
        };

        fs.promises.writeFile = async () => {
            throw new Error('Simulated write error');
        };

        try {
            // Call private method
            lockManager._writeLocks([{ filePath: 'test.ts', agentId: 'agent1', timestamp: Date.now() }]);
            // Wait for promise to resolve/reject internally
            await new Promise(resolve => setTimeout(resolve, 50));
        } finally {
            console.error = originalConsoleError;
        }

        assert.strictEqual(errorLogged, true, "Should have caught and logged the write error");
    });

});
